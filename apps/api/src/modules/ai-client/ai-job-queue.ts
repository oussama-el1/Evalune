// Owner: Member 3
import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common'
import { setTimeout as delay } from 'node:timers/promises'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'

export interface JobHandler {
  /** Does the work for one id. Throw to retry; throw an error with `retryable: false` to give up at once. */
  run(id: string, signal: AbortSignal): Promise<void>
  /** Called once when the job will not be tried again. Must not throw. */
  onGiveUp(id: string, error: unknown): Promise<void>
}

export interface QueueOptions {
  /** A run that takes longer is aborted and counts as a failed try. */
  timeoutMs: number
  maxAttempts: number
  /** Wait before try 2, 3, …; the last value repeats. */
  backoffMs: number[]
}

interface Job {
  id: string
  attempt: number
}

/** How long one id stays "already queued" if a worker dies without clearing it. */
const LOCK_SECONDS = 60 * 60
/** How long the worker blocks on an empty queue before checking delayed jobs again. */
const BLOCK_SECONDS = 2

const keys = (name: string) => ({
  ready: `ai:queue:${name}`,
  active: `ai:queue:${name}:active`,
  delayed: `ai:queue:${name}:delayed`,
  lock: (id: string) => `ai:job:${name}:${id}`,
})

/**
 * A small job queue on the shared Redis client (decision B5, G9). No new dependency.
 *
 * - `enqueue` adds an id once: a `SET NX` lock stops the same id being queued twice.
 * - One worker per queue, on its own connection (blocking `BLMOVE` would hold the shared one). It moves a
 *   job from `ready` to `active`, runs it with a time limit, then removes it. A failed try goes to `delayed`
 *   (a sorted set by retry time) until `maxAttempts`, then `onGiveUp` runs.
 * - On start, anything left in `active` (the API stopped mid-job) goes back to `ready`.
 * - A job holds only an id. The caller keeps the truth in its own table (Grading: `aiStatus = pending`) and
 *   queues again what is missing, so losing Redis loses no work.
 */
@Injectable()
export class AiJobQueue implements OnApplicationShutdown {
  private readonly logger = new Logger(AiJobQueue.name)
  private readonly workers: { stop: AbortController; done: Promise<void>; connection: RedisClient }[] = []

  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisClient) {}

  /** Queues `id` unless it is already waiting or running. Returns whether it was added. */
  async enqueue(name: string, id: string): Promise<boolean> {
    const key = keys(name)
    const locked = await this.redis.set(key.lock(id), '1', { NX: true, EX: LOCK_SECONDS })
    if (locked !== 'OK') return false
    await this.redis.lPush(key.ready, JSON.stringify({ id, attempt: 1 } satisfies Job))
    return true
  }

  /** Starts the worker of queue `name`. Call once, at application start. */
  async process(name: string, handler: JobHandler, options: QueueOptions): Promise<void> {
    const connection = this.redis.duplicate() as RedisClient
    connection.on('error', (error: Error) => this.logger.error(`Queue ${name}: ${error.message}`))
    await connection.connect()
    await this.recover(name)
    const stop = new AbortController()
    const done = this.loop(name, connection, handler, options, stop.signal)
    this.workers.push({ stop, done, connection })
  }

  async onApplicationShutdown(): Promise<void> {
    for (const worker of this.workers) worker.stop.abort()
    await Promise.all(this.workers.map(async (worker) => {
      await worker.done.catch(() => undefined)
      await worker.connection.close().catch(() => undefined)
    }))
    this.workers.length = 0
  }

  /** Jobs a stopped API left in `active` go back to `ready`. */
  private async recover(name: string): Promise<void> {
    const key = keys(name)
    let moved = 0
    while (await this.redis.lMove(key.active, key.ready, 'RIGHT', 'LEFT')) moved++
    if (moved > 0) this.logger.log(`Queue ${name}: ${moved} interrupted job(s) queued again.`)
  }

  private async loop(
    name: string,
    connection: RedisClient,
    handler: JobHandler,
    options: QueueOptions,
    stop: AbortSignal,
  ): Promise<void> {
    while (!stop.aborted) {
      try {
        await this.promoteDueJobs(name)
        const raw = await connection.blMove(keys(name).ready, keys(name).active, 'RIGHT', 'LEFT', BLOCK_SECONDS)
        if (raw) await this.runJob(name, String(raw), handler, options, stop)
      } catch (error) {
        if (stop.aborted) break
        this.logger.error(`Queue ${name}: ${error instanceof Error ? error.message : String(error)}`)
        await delay(1000, undefined, { signal: stop }).catch(() => undefined)
      }
    }
  }

  /** Moves delayed jobs whose retry time has come back to `ready`. */
  async promoteDueJobs(name: string, now = Date.now()): Promise<number> {
    const key = keys(name)
    const due = await this.redis.zRangeByScore(key.delayed, 0, now)
    let moved = 0
    for (const raw of due) {
      // Only the caller that removes it moves it, so two API instances never duplicate a job.
      if ((await this.redis.zRem(key.delayed, raw)) === 1) {
        await this.redis.lPush(key.ready, raw)
        moved++
      }
    }
    return moved
  }

  /** Runs one job taken from `active`. Exposed for tests. */
  async runJob(name: string, raw: string, handler: JobHandler, options: QueueOptions, stop?: AbortSignal): Promise<void> {
    const key = keys(name)
    const job = parseJob(raw)
    if (!job) {
      await this.redis.lRem(key.active, 1, raw)
      return
    }
    const timeout = AbortSignal.timeout(options.timeoutMs)
    const signal = stop ? AbortSignal.any([stop, timeout]) : timeout
    try {
      await raceAbort(handler.run(job.id, signal), signal)
      await this.redis.del(key.lock(job.id))
    } catch (error) {
      if (stop?.aborted) return // Left in `active`: recovered at the next start.
      const retryable = (error as { retryable?: unknown })?.retryable !== false
      if (retryable && job.attempt < options.maxAttempts) {
        const wait = options.backoffMs[Math.min(job.attempt - 1, options.backoffMs.length - 1)] ?? 0
        await this.redis.zAdd(key.delayed, { score: Date.now() + wait, value: JSON.stringify({ id: job.id, attempt: job.attempt + 1 }) })
      } else {
        this.logger.warn(`Queue ${name}: job ${job.id} gave up after ${job.attempt} try(s).`)
        await handler.onGiveUp(job.id, error).catch((giveUpError: unknown) =>
          this.logger.error(`Queue ${name}: onGiveUp failed for ${job.id}: ${String(giveUpError)}`))
        await this.redis.del(key.lock(job.id))
      }
    }
    await this.redis.lRem(key.active, 1, raw)
  }
}

function parseJob(raw: string): Job | null {
  try {
    const job = JSON.parse(raw) as Partial<Job>
    return typeof job.id === 'string' && typeof job.attempt === 'number' ? { id: job.id, attempt: job.attempt } : null
  } catch {
    return null
  }
}

/** Rejects as soon as `signal` aborts, even if `work` ignores it. */
function raceAbort<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    work.then(
      (value) => { signal.removeEventListener('abort', onAbort); resolve(value) },
      (error: unknown) => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
  })
}
