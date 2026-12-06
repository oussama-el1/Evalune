import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { ASSISTANT_QUESTIONS_PER_MINUTE } from '@evalune/contracts'
import type { Request } from 'express'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import { REDIS_CLIENT } from '../../src/redis/redis.constants'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import { AiClientService, AiServiceError, type AskEvent } from '../../src/modules/ai-client/ai-client.service'
import { AssistantController } from '../../src/modules/ai-client/assistant.controller'
import { AssistantService } from '../../src/modules/ai-client/assistant.service'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { UsersService } from '../../src/modules/users/users.service'

const teacherId = randomUUID()
const otherTeacherId = randomUUID()
const studentId = randomUUID()
const adminId = randomUUID()

class FakeAi {
  available = true
  fails = false
  questions: string[] = []

  async health() {
    return this.available
  }

  async *streamAsk(question: string): AsyncGenerator<AskEvent> {
    this.questions.push(question)
    yield { event: 'delta', text: 'Open ' }
    yield { event: 'delta', text: 'Grading.' }
    if (this.fails) throw new AiServiceError('unavailable', 'The AI stopped while writing its answer.')
    yield { event: 'done', result: { answer: 'Open Grading.', sources: ['Reviewing short answers'] } }
  }
}

/** Fixed 60 s windows, like Redis INCR + EXPIRE. */
class FakeRedis {
  counts = new Map<string, number>()
  expiries = new Map<string, number>()
  async incr(key: string) {
    const next = (this.counts.get(key) ?? 0) + 1
    this.counts.set(key, next)
    return next
  }
  async expire(key: string, seconds: number) {
    this.expiries.set(key, seconds)
    return 1
  }
  async ttl(key: string) {
    return this.expiries.has(key) ? 37 : -1
  }
}

async function startApi(test: TestContext) {
  const ai = new FakeAi()
  const redis = new FakeRedis()

  @Module({
    controllers: [AssistantController],
    providers: [
      AssistantService,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: AiClientService, useValue: ai },
      { provide: REDIS_CLIENT, useValue: redis },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === studentId ? 'student' : 'teacher',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
        }),
      } },
    ],
  })
  class TestModule {}

  const app = await NestFactory.create<NestExpressApplication>(TestModule, { logger: false, abortOnError: false })
  test.after(() => app.close())
  app.setGlobalPrefix('api/v1')
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    stopAtFirstError: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  }))
  app.useGlobalFilters(new HttpExceptionFilter())
  await app.listen(0, '127.0.0.1')
  const url = await app.getUrl()

  const ask = (body: unknown, userId: string | null = teacherId) =>
    fetch(`${url}/api/v1/assistant/ask`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream', ...(userId && { 'x-test-user': userId }) },
      body: JSON.stringify(body),
    })
  return { ai, redis, ask }
}

function readEvents(text: string): { event: string; data: unknown }[] {
  return text.trim().split('\n\n').filter(Boolean).map((block) => {
    const event = /^event: (.*)$/m.exec(block)![1]!
    const data = JSON.parse(/^data: (.*)$/m.exec(block)![1]!)
    return { event, data }
  })
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

it('streams the answer to a teacher, sending only the trimmed question to the AI', async (t) => {
  const { ai, ask } = await startApi(t)
  const response = await ask({ question: '  How do I grade short answers?  ' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', /^text\/event-stream/)
  assert.equal(response.headers.get('cache-control'), 'no-cache, no-transform')
  assert.deepEqual(readEvents(await response.text()), [
    { event: 'delta', data: { text: 'Open ' } },
    { event: 'delta', data: { text: 'Grading.' } },
    { event: 'done', data: { answer: 'Open Grading.', sources: ['Reviewing short answers'] } },
  ])
  assert.deepEqual(ai.questions, ['How do I grade short answers?'])
})

it('is for signed-in teachers only', async (t) => {
  const { ai, ask } = await startApi(t)
  await assertError(await ask({ question: 'Hi?' }, null), 401, 'UNAUTHENTICATED')
  await assertError(await ask({ question: 'Hi?' }, studentId), 403, 'FORBIDDEN')
  await assertError(await ask({ question: 'Hi?' }, adminId), 403, 'FORBIDDEN')
  assert.deepEqual(ai.questions, [])
})

it('refuses a blank, too long or malformed question before calling the AI', async (t) => {
  const { ai, redis, ask } = await startApi(t)
  for (const body of [{ question: '   ' }, { question: 'x'.repeat(501) }, { question: 42 }, {}, { question: 'Hi?', extra: 1 }]) {
    await assertError(await ask(body), 422, 'VALIDATION_FAILED')
  }
  assert.deepEqual(ai.questions, [])
  assert.equal(redis.counts.size, 0, 'refused questions do not use the quota')
})

it(`allows ${ASSISTANT_QUESTIONS_PER_MINUTE} questions per minute per teacher, then answers 429 with Retry-After`, async (t) => {
  const { ai, redis, ask } = await startApi(t)
  for (let i = 0; i < ASSISTANT_QUESTIONS_PER_MINUTE; i++) {
    const response = await ask({ question: `Question ${i}?` })
    assert.equal(response.status, 200)
    await response.text()
  }
  const refused = await ask({ question: 'One more?' })
  assert.equal(refused.headers.get('retry-after'), '37')
  const body = await assertError(refused, 429, 'TOO_MANY_REQUESTS')
  assert.match(body.message, /5 questions per minute/)
  assert.equal(ai.questions.length, ASSISTANT_QUESTIONS_PER_MINUTE, 'a refused question never reaches the AI')
  assert.equal(redis.expiries.get(`ai:rate:assistant:${teacherId}`), 60)

  // Another teacher has their own quota.
  const other = await ask({ question: 'Mine?' }, otherTeacherId)
  assert.equal(other.status, 200)
  await other.text()
})

it('answers 503 when the AI service is down, and an error event when the stream breaks', async (t) => {
  const { ai, ask } = await startApi(t)
  ai.available = false
  await assertError(await ask({ question: 'How?' }), 503, 'AI_UNAVAILABLE')
  assert.deepEqual(ai.questions, [])

  ai.available = true
  ai.fails = true
  const response = await ask({ question: 'How?' })
  assert.equal(response.status, 200)
  const events = readEvents(await response.text())
  assert.deepEqual(events.at(-1), {
    event: 'error',
    data: { code: 'AI_UNAVAILABLE', message: 'The assistant stopped before finishing. Try again.' },
  })
})
