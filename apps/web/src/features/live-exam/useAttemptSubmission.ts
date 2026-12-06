import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RecoverAttemptResponse, SubmitAttemptResponse } from '@evalune/contracts'
import { getAuthenticationGeneration } from '@/lib/api'
import { attemptApi } from './attempt-api'
import type { AnswerAutosave } from './answer-autosave'

type Phase = 'editing' | 'flushing' | 'blocked' | 'submitting' | 'recovering' | 'uncertain' | 'retry' | 'terminal'

export function useAttemptSubmission({ attemptId, autosave, eligible, expired, terminal, credential, discover, confirm }: {
  attemptId: string
  autosave: AnswerAutosave
  eligible: () => boolean
  expired: boolean
  terminal: boolean
  credential: () => string | undefined
  discover: (attemptId: string, signal: AbortSignal) => Promise<RecoverAttemptResponse | null>
  confirm: (attemptId: string, receipt: SubmitAttemptResponse) => boolean
}) {
  const [phase, setPhase] = useState<Phase>('editing')
  const current = useRef<Phase>('editing')
  const scope = useRef<{ auth: ReturnType<typeof getAuthenticationGeneration>; controller: AbortController } | null>(null)
  const latest = useRef({ eligible, credential, confirm, discover })
  latest.current = { eligible, credential, confirm, discover }

  useLayoutEffect(() => {
    const controller = new AbortController()
    scope.current = { auth: getAuthenticationGeneration(), controller }
    return () => { scope.current = null; controller.abort() }
  }, [attemptId])

  function set(next: Phase) {
    current.current = next
    setPhase(next)
  }

  function start() {
    if (terminal || current.current !== 'editing' || !eligible()) return
    set('flushing')
    autosave.flushDebounced()
  }

  async function request(kind: 'submit' | 'check') {
    const previous = current.current
    const owner = scope.current
    if (!owner || owner.auth.ended || owner.auth !== getAuthenticationGeneration() || terminal) return
    const active = () => scope.current === owner && !owner.controller.signal.aborted
      && owner.auth === getAuthenticationGeneration() && !owner.auth.ended && current.current !== 'terminal'
    if (kind === 'submit') {
      if (previous !== 'flushing' && previous !== 'retry') return
      const token = latest.current.credential()
      if (!token || !latest.current.eligible() || autosave.hasUnresolved()) return
      set('submitting')
      try {
        const receipt = await attemptApi.submit(attemptId, AbortSignal.any([owner.controller.signal, AbortSignal.timeout(8000)]), token)
        if (!active()) return
        if (!latest.current.confirm(attemptId, receipt)) throw new Error('Invalid submission receipt')
        set('terminal')
        return
      } catch {
        if (!active()) return
      }
    } else if (previous !== 'uncertain' && previous !== 'retry') return

    // Keep editing frozen after an ambiguous POST. Even an active observation
    // does not justify edits while the original command might still arrive.
    set('recovering')
    try {
      const value = await latest.current.discover(attemptId, AbortSignal.any([owner.controller.signal, AbortSignal.timeout(8000)]))
      if (active()) set(value?.submittedAt ? 'terminal'
        : value?.status === 'in_progress' && value.endsAt
          && Date.parse(value.serverTime) < Date.parse(value.endsAt) ? 'retry' : 'uncertain')
    } catch {
      if (active()) set('uncertain')
    }
  }

  useLayoutEffect(() => {
    if (terminal && current.current !== 'terminal') set('terminal')
  }, [terminal])

  useEffect(() => {
    if (current.current !== 'flushing' || terminal) return
    const save = autosave.summary().state
    if (!eligible() || ['invalid', 'reconcile', 'unable'].includes(save)) {
      set('blocked')
    } else if (save === 'saved') {
      void request('submit')
    } else {
      autosave.flushDebounced()
    }
  })

  useEffect(() => {
    if (!expired || terminal) return
    const controller = new AbortController()
    let timer: number
    let checks = 0
    async function check() {
      if (controller.signal.aborted) return
      try {
        const value = await discover(attemptId, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
        if (value?.submittedAt) return
      } catch {
        // The status action remains available when the automatic checks end.
      }
      if (!controller.signal.aborted && ++checks < 6) timer = window.setTimeout(check, 3000)
    }
    void check()
    return () => { controller.abort(); window.clearTimeout(timer) }
  }, [attemptId, discover, expired, terminal])

  return {
    phase, start,
    canEdit: () => current.current === 'editing',
    keepWorking: () => { if (current.current === 'blocked') set('editing') },
    check: () => void request('check'),
    retry: () => void request('submit'),
  }
}
