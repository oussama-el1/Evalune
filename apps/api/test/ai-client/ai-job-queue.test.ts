import 'reflect-metadata'
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import type { RedisClient } from '../../src/redis/redis.constants'
import { AiJobQueue, type JobHandler } from '../../src/modules/ai-client/ai-job-queue'

/** The few Redis commands the queue uses, in memory. Lists keep Redis order: index 0 is the LEFT end. */
class FakeRedis {
  strings = new Map<string, string>()
  lists = new Map<string, string[]>()
  zsets = new Map<string, Map<string, number>>()

  list(key: string) {
    if (!this.lists.has(key)) this.lists.set(key, [])
    return this.lists.get(key)!
  }
  private zset(key: string) {
    if (!this.zsets.has(key)) this.zsets.set(key, new Map())
    return this.zsets.get(key)!
  }
  async set(key: string, value: string, options?: { NX?: boolean }) {
    if (options?.NX && this.strings.has(key)) return null
    this.strings.set(key, value)
    return 'OK'
  }
  async del(key: string) {
    return this.strings.delete(key) ? 1 : 0
  }
  async lPush(key: string, value: string) {
    return this.list(key).unshift(value)
  }
  async lMove(from: string, to: string, _side: 'RIGHT', _toSide: 'LEFT') {
    const value = this.list(from).pop()
    if (value === undefined) return null
    this.list(to).unshift(value)
    return value
  }
  async blMove(from: string, to: string, side: 'RIGHT', toSide: 'LEFT') {
    const value = await this.lMove(from, to, side, toSide)
    if (value === null) await delay(5)
    return value
  }
  async lRem(key: string, _count: number, value: string) {
    const list = this.list(key)
    const index = list.indexOf(value)
    if (index === -1) return 0
    list.splice(index, 1)
    return 1
  }
  async zAdd(key: string, member: { score: number; value: string }) {
    this.zset(key).set(member.value, member.score)
    return 1
  }
  async zRangeByScore(key: string, min: number, max: number) {
    return [...this.zset(key)].filter(([, score]) => score >= min && score <= max).map(([value]) => value)
  }
  async zRem(key: string, value: string) {
    return this.zset(key).delete(value) ? 1 : 0
  }
  duplicate() {
    return Object.assign(Object.create(this), { connect: async () => undefined, close: async () => undefined, on: () => undefined })
  }
}

const options = { timeoutMs: 1000, maxAttempts: 3, backoffMs: [100, 500] }

function setup() {
  const redis = new FakeRedis()
  const queue = new AiJobQueue(redis as unknown as RedisClient)
  const calls: string[] = []
  const gaveUp: { id: string; error: unknown }[] = []
  let behaviour: (id: string) => Promise<void> = async () => undefined
  const handler: JobHandler = {
    run: async (id) => { calls.push(id); await behaviour(id) },
    onGiveUp: async (id, error) => { gaveUp.push({ id, error }) },
  }
  /** Takes the next ready job the way the worker does, and runs it. */
  const runNext = async () => {
    const raw = await redis.lMove('ai:queue:test', 'ai:queue:test:active', 'RIGHT', 'LEFT')
    assert.ok(raw, 'a job is ready')
    await queue.runJob('test', raw, handler, options)
  }
  return { redis, queue, handler, calls, gaveUp, runNext, fail: (next: typeof behaviour) => { behaviour = next } }
}

it('queues an id only once while it waits or runs, and again after it finished', async () => {
  const { redis, queue, runNext } = setup()
  assert.equal(await queue.enqueue('test', 'a'), true)
  assert.equal(await queue.enqueue('test', 'a'), false)
  assert.equal(redis.list('ai:queue:test').length, 1)
  await runNext()
  assert.deepEqual(redis.list('ai:queue:test:active'), [], 'a finished job leaves the active list')
  assert.equal(await queue.enqueue('test', 'a'), true)
})

it('retries a failed job later, then gives up after the last try', async () => {
  const { redis, queue, calls, gaveUp, runNext, fail } = setup()
  fail(async () => { throw new Error('AI down') })
  await queue.enqueue('test', 'a')

  await runNext()
  const [delayed] = redis.zsets.get('ai:queue:test:delayed')!
  assert.deepEqual(JSON.parse(delayed![0]), { id: 'a', attempt: 2 })
  assert.ok(delayed![1] >= Date.now() + 50, 'waits before the next try')
  assert.equal(await queue.promoteDueJobs('test'), 0, 'not before its time')

  assert.equal(await queue.promoteDueJobs('test', Date.now() + 1000), 1)
  await runNext()
  await queue.promoteDueJobs('test', Date.now() + 10_000)
  await runNext()
  assert.deepEqual(calls, ['a', 'a', 'a'])
  assert.equal(gaveUp.length, 1)
  assert.equal((gaveUp[0]!.error as Error).message, 'AI down')
  assert.equal(await queue.enqueue('test', 'a'), true, 'the lock is cleared after giving up')
})

it('gives up at once on an error that must not be retried', async () => {
  const { queue, calls, gaveUp, runNext, fail } = setup()
  fail(async () => { throw Object.assign(new Error('refused'), { retryable: false }) })
  await queue.enqueue('test', 'a')
  await runNext()
  assert.deepEqual(calls, ['a'])
  assert.equal(gaveUp.length, 1)
})

it('counts a run over the time limit as a failed try', async () => {
  const { redis, queue, handler, fail } = setup()
  fail(() => new Promise(() => undefined)) // never ends
  await queue.enqueue('test', 'a')
  const raw = (await redis.lMove('ai:queue:test', 'ai:queue:test:active', 'RIGHT', 'LEFT'))!
  await queue.runJob('test', raw, handler, { ...options, timeoutMs: 20 })
  assert.equal(redis.zsets.get('ai:queue:test:delayed')?.size, 1)
})

it('runs queued jobs in the background and puts interrupted ones back at start', async () => {
  const { redis, queue, handler, calls } = setup()
  // A job the API was running when it stopped.
  redis.list('ai:queue:test:active').push(JSON.stringify({ id: 'interrupted', attempt: 1 }))
  await queue.process('test', handler, options)
  await queue.enqueue('test', 'new')
  for (let i = 0; i < 100 && calls.length < 2; i++) await delay(5)
  await queue.onApplicationShutdown()
  assert.deepEqual(calls.sort(), ['interrupted', 'new'])
})
