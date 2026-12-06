import type { IntegrityEventInput, IntegrityEventRequest, IntegrityEventResponse } from '@evalune/contracts'
import { ApiError } from '@/lib/api'

const BATCH_SIZE = 100
const CAPACITY = 300
const RETRY_DELAYS = [300, 1000, 2500]
const REQUEST_TIMEOUT = 8000

export type IntegrityDeliveryFailure = 'authorization' | 'conflict' | 'validation' | 'limit' | 'transport'

export function integrityDeliveryFailure(error: unknown): IntegrityDeliveryFailure {
  if (error instanceof ApiError) {
    if ([401, 403, 404].includes(error.status)) return 'authorization'
    if (error.status === 409) return 'conflict'
    if ([400, 422].includes(error.status)) return 'validation'
    if (error.status === 429) return 'limit'
  }
  return 'transport'
}

type QueueOptions = {
  send: (batch: IntegrityEventRequest, signal: AbortSignal) => Promise<IntegrityEventResponse>
  eligible: (replaying: boolean) => boolean
  received: (reply: IntegrityEventResponse) => void
  uncertain: () => void
  failed: (failure: IntegrityDeliveryFailure) => void
  overflow: () => void
}

export function createIntegrityQueue(options: QueueOptions) {
  let pending: IntegrityEventInput[] = []
  let batch: IntegrityEventRequest | undefined
  let active: AbortController | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let retry = 0
  let enabled = false
  let stopped = false
  let disposed = false

  function schedule(delay: number) {
    if (timer !== undefined || active || !enabled || stopped || disposed || !options.eligible(Boolean(batch))) return
    timer = setTimeout(() => {
      timer = undefined
      void send()
    }, delay)
  }

  async function send() {
    if (!enabled || stopped || disposed || active || !options.eligible(Boolean(batch))) return
    if (!batch && pending.length) {
      const events = pending.splice(0, BATCH_SIZE)
      Object.freeze(events)
      batch = Object.freeze({ events })
    }
    if (!batch) return
    const controller = new AbortController()
    active = controller
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
    let delay = 0
    try {
      const reply = await options.send(batch, controller.signal)
      if (disposed || stopped) return
      batch = undefined
      retry = 0
      options.received(reply)
    } catch (error) {
      if (disposed || stopped) return
      const failure = integrityDeliveryFailure(error)
      if (failure === 'transport') options.uncertain()
      if (failure === 'transport' && retry < RETRY_DELAYS.length) {
        delay = RETRY_DELAYS[retry++]
      } else {
        stopped = true
        if (failure !== 'transport') batch = undefined
        options.failed(failure)
      }
    } finally {
      clearTimeout(timeout)
      active = undefined
      if (batch || pending.length) schedule(delay)
    }
  }

  return {
    add(event: IntegrityEventInput) {
      if (disposed || stopped || !enabled || !options.eligible(false)) return
      if (pending.length + (batch?.events.length ?? 0) >= CAPACITY) {
        options.overflow()
        return
      }
      pending.push(Object.freeze({ ...event, details: event.details ? Object.freeze(structuredClone(event.details)) : undefined }))
      schedule(120)
    },
    setEnabled(next: boolean) {
      enabled = next
      if (next && (batch || pending.length)) schedule(0)
      else if (!next) { clearTimeout(timer); timer = undefined }
    },
    discardPending() { pending = [] },
    resume() {
      if (disposed) return
      stopped = false
      retry = 0
      if (batch || pending.length) schedule(0)
    },
    stop() {
      stopped = true
      clearTimeout(timer)
      timer = undefined
      pending = []
      batch = undefined
      active?.abort()
    },
    dispose() {
      disposed = true
      clearTimeout(timer)
      active?.abort()
      pending = []
      batch = undefined
    },
  }
}
