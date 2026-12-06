import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import { Global, HttpStatus, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { ShortAnswerGradingResponse, ShortAnswerQueueResponse } from '@evalune/contracts'
import { AppError } from '../../src/common/errors/app-error'
import { ATTEMPT_SUBMITTED, type AttemptSubmitted } from '../../src/common/events'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import type { ExamStatus, Prisma } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { REDIS_CLIENT } from '../../src/redis/redis.constants'
import { AuditService } from '../../src/modules/access-control/audit.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { ExamOwnerGuard } from '../../src/modules/access-control/guards/exam-owner.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import {
  AiClientService,
  AiServiceError,
  type ShortScoreEvent,
  type ShortScoreInput,
  type ShortScoreResult,
} from '../../src/modules/ai-client/ai-client.service'
import { AiJobQueue, type JobHandler } from '../../src/modules/ai-client/ai-job-queue'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { AnswerGradingController } from '../../src/modules/grading/answer-grading.controller'
import { ExamGradingController } from '../../src/modules/grading/exam-grading.controller'
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { GradingListener } from '../../src/modules/grading/grading.listener'
import { GradingService } from '../../src/modules/grading/grading.service'
import { ShortAnswerGradingService } from '../../src/modules/grading/short-answer-grading.service'
import { IntegrityService } from '../../src/modules/integrity/integrity.service'
import { SimilarAnswersService } from '../../src/modules/grading/similar-answers.service'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const teacherId: string = randomUUID()
const otherTeacherId: string = randomUUID()
const studentId: string = randomUUID()
const adminId: string = randomUUID()
const examId: string = randomUUID()
const organizationId = randomUUID()
const shortId: string = randomUUID()
const singleId: string = randomUUID()
const notesId: string = randomUUID()
const attemptIds: string[] = [randomUUID(), randomUUID(), randomUUID()]
const studentIds: string[] = [randomUUID(), randomUUID(), randomUUID()]
const studentNames = ['Amina Benali', 'Youssef Idrissi', 'Sara Haddad']

const frozen = {
  [shortId]: {
    type: 'short', text: 'Explain photosynthesis.', options: [], correctOptionIds: [], partialCredit: false, points: 4,
    referenceAnswer: 'Plants turn light, water and CO2 into sugar and oxygen.', gradingNotes: 'Accept "glucose".',
  },
  [singleId]: {
    type: 'qcm_single', text: 'Capital of Morocco?', options: [{ id: 'a', text: 'Rabat' }, { id: 'b', text: 'Fes' }],
    correctOptionIds: ['a'], partialCredit: false, points: 1,
  },
  [notesId]: {
    type: 'short', text: 'Name the powerhouse of the cell.', options: [], correctOptionIds: [], partialCredit: false, points: 2,
    referenceAnswer: 'The mitochondria.',
  },
}

interface StoredAnswer { id: string; attemptId: string; questionId: string; selectedOptionIds: string[]; text: string | null }
interface StoredGrade {
  answerId: string
  attemptId: string
  examId: string
  questionId: string
  autoScore: number | null
  aiStatus: 'pending' | 'ready' | 'failed' | null
  aiScore: number | null
  aiReason: string | null
  aiConfidence: number | null
  finalScore: number | null
  comment: string | null
  confirmedById: string | null
  confirmedAt: Date | null
}

const DECIMAL_FIELDS = ['autoScore', 'aiScore', 'aiConfidence', 'finalScore'] as const
const withDecimals = (grade: StoredGrade) => {
  const row: Record<string, unknown> = { ...grade }
  for (const field of DECIMAL_FIELDS) {
    const value = grade[field]
    row[field] = value === null ? null : { toNumber: () => value }
  }
  return row
}

/** The Prisma `where` shapes this module uses: value, null, { in }, { not }. */
function matches(row: Record<string, unknown>, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, condition]) => {
    const value = row[key]
    if (condition === null) return value === null
    if (condition && typeof condition === 'object' && 'in' in condition) return (condition.in as unknown[]).includes(value)
    if (condition && typeof condition === 'object' && 'not' in condition) {
      return condition.not === null ? value !== null && value !== undefined : value !== condition.not
    }
    return value === condition
  })
}

class FakeAi {
  available = true
  /** What scoreShort / the stream return, by student answer text. */
  results = new Map<string, ShortScoreResult | AiServiceError>()
  streamFails = false
  calls: ShortScoreInput[] = []

  async health() {
    return this.available
  }

  async scoreShort(input: ShortScoreInput): Promise<ShortScoreResult> {
    this.calls.push(input)
    const result = this.results.get(input.studentAnswer) ?? { suggestedScore: 3, reason: 'Mostly right.', confidence: 0.9 }
    if (result instanceof Error) throw result
    return result
  }

  async *streamShortScore(input: ShortScoreInput): AsyncGenerator<ShortScoreEvent> {
    this.calls.push(input)
    const result = this.results.get(input.studentAnswer)
    if (result instanceof Error) throw result
    yield { event: 'delta', text: 'Mentions light ' }
    yield { event: 'delta', text: 'and sugar.' }
    if (this.streamFails) throw new AiServiceError('unavailable', 'The AI stopped while writing its reason.')
    yield { event: 'done', result: { suggestedScore: 3.5, reason: 'Mentions light and sugar.', confidence: 0.8 } }
  }
}

class FakeRedis {
  values = new Map<string, string>()
  async set(key: string, value: string, options?: { NX?: boolean }) {
    if (options?.NX && this.values.has(key)) return null
    this.values.set(key, value)
    return 'OK'
  }
  async del(key: string) {
    return this.values.delete(key) ? 1 : 0
  }
  async incr(key: string) {
    const next = Number(this.values.get(key) ?? 0) + 1
    this.values.set(key, String(next))
    return next
  }
  async expire() {
    return 1
  }
  async ttl() {
    return 42
  }
}

async function startApi(test: TestContext, options: { status?: ExamStatus; suspended?: boolean } = {}) {
  const answers: StoredAnswer[] = [
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: shortId, selectedOptionIds: [], text: 'Light becomes sugar.' },
    { id: randomUUID(), attemptId: attemptIds[1]!, questionId: shortId, selectedOptionIds: [], text: '   ' },
    { id: randomUUID(), attemptId: attemptIds[2]!, questionId: shortId, selectedOptionIds: [], text: 'Plants eat light.' },
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: notesId, selectedOptionIds: [], text: 'Mitochondria' },
    { id: randomUUID(), attemptId: attemptIds[0]!, questionId: singleId, selectedOptionIds: ['a'], text: null },
  ]
  const state = {
    /** The exam row is locked in the current transaction (grades are written after it, never before). */
    examLocked: false,
    grades: [] as StoredGrade[],
    audits: [] as Prisma.AuditEventUncheckedCreateInput[],
    /** Attempts that are not submitted (their answers are invisible to grading). */
    unsubmitted: new Set<string>(),
  }
  const exam = {
    id: examId,
    organizationId,
    ownerId: teacherId,
    title: 'Biology midterm',
    status: options.status ?? 'closed',
    type: 'remote',
    code: 'BIO-123',
    windowStartsAt: new Date('2026-10-01T09:00:00.000Z'),
    windowEndsAt: new Date('2026-10-01T11:00:00.000Z'),
    durationMinutes: 60,
    lateJoinMinutes: 0,
  }
  const examQuestions = [shortId, singleId, notesId].map((questionId, position) => ({
    id: randomUUID(), examId, questionId, position, frozen: frozen[questionId],
  }))
  const submitted = (answer: StoredAnswer) => !state.unsubmitted.has(answer.attemptId)
  const inIds = (filter: { in: string[] } | undefined, value: string) => !filter || filter.in.includes(value)

  const prisma = {
    exam: {
      findUnique: async ({ where }: { where: { id: string } }) => (where.id === examId ? exam : null),
    },
    // Member 1's table: the exam has 3 eligible invitations.
    examInvitation: {
      groupBy: async () => [{ examId, _count: { _all: 3 } }],
    },
    examQuestion: {
      findMany: async ({ where }: { where: { examId: string } }) => examQuestions.filter((row) => row.examId === where.examId),
    },
    answer: {
      findMany: async ({ where }: { where: { questionId?: { in: string[] } } }) =>
        answers.filter((answer) => submitted(answer) && inIds(where.questionId, answer.questionId)),
      count: async ({ where }: { where: { questionId?: { in: string[] } } }) =>
        answers.filter((answer) => submitted(answer) && inIds(where.questionId, answer.questionId)).length,
      findUnique: async ({ where }: { where: { id: string } }) => {
        const answer = answers.find((row) => row.id === where.id)
        if (!answer) return null
        const index = attemptIds.indexOf(answer.attemptId)
        return {
          ...answer,
          attempt: { examId, studentId: studentIds[index]!, submittedAt: submitted(answer) ? new Date() : null },
        }
      },
    },
    // Member 2's table, read by the overview's QCM summary: every submitted attempt received every question.
    attemptQuestion: {
      findMany: async ({ where }: { where: { examQuestion: { questionId: { in: string[] } } } }) =>
        attemptIds.filter((id) => !state.unsubmitted.has(id)).flatMap(() => examQuestions
          .filter((row) => where.examQuestion.questionId.in.includes(row.questionId))
          .map((row) => ({ examQuestion: { questionId: row.questionId } }))),
    },
    // Member 4's table, read by the overview's Integrity panel: no case in these tests.
    integrityCase: { findMany: async () => [] },
    attempt: {
      groupBy: async () => [{ examId, _count: { _all: attemptIds.length } }],
      findMany: async ({ where }: { where: { id: { in: string[] } } }) =>
        attemptIds.filter((id) => where.id.in.includes(id)).map((id) => ({ id, studentId: studentIds[attemptIds.indexOf(id)]! })),
    },
    answerGrade: {
      findMany: async ({ where }: { where?: Record<string, unknown> }) =>
        state.grades.filter((grade) => matches({ ...grade }, where)).map(withDecimals),
      findUnique: async ({ where }: { where: { answerId: string } }) => {
        const grade = state.grades.find((row) => row.answerId === where.answerId)
        return grade ? withDecimals(grade) : null
      },
      createMany: async ({ data, skipDuplicates }: { data: Partial<StoredGrade>[]; skipDuplicates: boolean }) => {
        assert.equal(skipDuplicates, true)
        assert.ok(state.examLocked, 'the exam row is locked before grades are written')
        let count = 0
        for (const row of data) {
          if (state.grades.some((grade) => grade.answerId === row.answerId)) continue
          state.grades.push({
            autoScore: null, aiStatus: null, aiScore: null, aiReason: null, aiConfidence: null, finalScore: null,
            comment: null, confirmedById: null, confirmedAt: null, ...row,
          } as StoredGrade)
          count++
        }
        return { count }
      },
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Partial<StoredGrade> }) => {
        const rows = state.grades.filter((grade) => matches({ ...grade }, where))
        for (const row of rows) Object.assign(row, data)
        return { count: rows.length }
      },
      update: async ({ where, data }: { where: { answerId: string }; data: Partial<StoredGrade> }) => {
        const row = state.grades.find((grade) => grade.answerId === where.answerId)
        if (!row) throw new Error('Record to update not found.')
        Object.assign(row, data)
        return row
      },
    },
    auditEvent: {
      create: async ({ data }: { data: Prisma.AuditEventUncheckedCreateInput }) => {
        state.audits.push(data)
        return { id: randomUUID() }
      },
    },
    // ExamsService.lockForSession: SELECT ... FROM exams ... FOR UPDATE
    $queryRaw: async () => {
      state.examLocked = true
      return [{ id: examId }]
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      state.examLocked = false
      const grades = structuredClone(state.grades)
      const audits = [...state.audits]
      try {
        return await run(prisma)
      } catch (error) {
        state.grades = grades
        state.audits = audits
        throw error
      } finally {
        state.examLocked = false
      }
    },
  }

  const ai = new FakeAi()
  const redis = new FakeRedis()
  const queue = {
    enqueued: [] as string[],
    started: [] as string[],
    handler: null as JobHandler | null,
    async enqueue(_name: string, id: string) {
      this.enqueued.push(id)
      return true
    },
    async process(name: string, handler: JobHandler) {
      this.started.push(name)
      this.handler = handler
    },
  }

  /** The real owner services grading calls; their read methods use only `this.prisma`, here the fake. */
  const onFakePrisma = <T extends object>(service: { prototype: T }): T =>
    Object.assign(Object.create(service.prototype) as T, { prisma })

  @Global()
  @Module({
    providers: [{ provide: PrismaService, useValue: prisma }, AuditService],
    exports: [PrismaService, AuditService],
  })
  class TestPersistenceModule {}

  @Module({
    imports: [EventEmitterModule.forRoot(), TestPersistenceModule],
    controllers: [ExamGradingController, AnswerGradingController],
    providers: [
      GradingDataService,
      GradingService,
      ShortAnswerGradingService,
      GradingListener,
      // Similar answers (US-36) have their own tests: similar-answer-routes.test.ts.
      { provide: SimilarAnswersService, useValue: { countOpen: async () => 0, checkOnClose: async () => undefined } },
      ExamsService,
      ExamOwnerGuard,
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: AiClientService, useValue: ai },
      { provide: AiJobQueue, useValue: queue },
      { provide: REDIS_CLIENT, useValue: redis },
      { provide: OrganizationsService, useValue: {
        getMembership: async (orgId: string, userId: string) =>
          orgId === organizationId && userId !== studentId ? { role: 'member' } : null,
        requireWritable: async () => {
          if (options.suspended) {
            throw new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended.')
          }
          return { id: organizationId, name: 'Lycée' }
        },
      } },
      { provide: InvitationsService, useValue: Object.assign(onFakePrisma(InvitationsService), {
        findForStudent: async () => ({ id: randomUUID(), status: 'joined' }),
      }) },
      { provide: ExamSessionsService, useValue: onFakePrisma(ExamSessionsService) },
      { provide: IntegrityService, useValue: onFakePrisma(IntegrityService) },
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
        getSummaries: async (ids: string[]) => ids.flatMap((id) => {
          if (id === teacherId) return [{ id, name: 'Mme Alaoui', email: 't@example.test', avatarUrl: null }]
          const index = studentIds.indexOf(id)
          return index === -1 ? [] : [{ id, name: studentNames[index]!, email: `s${index}@example.test`, avatarUrl: null }]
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

  const request = (method: string, path: string, userId: string | null, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/v1${path}`, {
      method,
      headers: {
        ...(userId && { 'x-test-user': userId }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  /** What ExamSessionsService.submit emits after its commit, for every fixture attempt. */
  async function submitAll() {
    const emitter = app.get(EventEmitter2)
    for (const [index, attemptId] of attemptIds.entries()) {
      const event: AttemptSubmitted = {
        attemptId,
        examId,
        studentId: studentIds[index]!,
        submittedAt: new Date(),
        reason: 'student',
        answers: answers
          .filter((answer) => answer.attemptId === attemptId)
          .map(({ id, questionId, selectedOptionIds, text }) => ({ answerId: id, questionId, selectedOptionIds, text })),
      }
      await emitter.emitAsync(ATTEMPT_SUBMITTED, event)
    }
    await waitFor(() => state.grades.length === answers.length)
  }

  const service = app.get(ShortAnswerGradingService)
  const answerOf = (questionId: string, attempt: number) =>
    answers.find((answer) => answer.questionId === questionId && answer.attemptId === attemptIds[attempt])!
  const gradeOf = (answerId: string) => state.grades.find((grade) => grade.answerId === answerId)!

  return {
    state,
    answers,
    ai,
    redis,
    queue,
    service,
    answerOf,
    gradeOf,
    submitAll,
    /** Runs the queue worker on every pending answer, as AiJobQueue would. */
    runWorker: async () => {
      for (const grade of state.grades.filter((row) => row.aiStatus === 'pending')) {
        await service.runSuggestion(grade.answerId, new AbortController().signal).catch(() => undefined)
      }
    },
    overview: (userId: string | null = teacherId) => request('GET', `/exams/${examId}/grading`, userId),
    queueList: (query = '', userId: string | null = teacherId, id: string = examId) =>
      request('GET', `/exams/${id}/grading/short-answers${query}`, userId),
    detail: (answerId: string, userId: string | null = teacherId) => request('GET', `/answers/${answerId}/grading`, userId),
    suggest: (answerId: string, userId: string | null = teacherId) => request('POST', `/answers/${answerId}/suggestion`, userId),
    suggestStream: (answerId: string, userId: string | null = teacherId) =>
      request('POST', `/answers/${answerId}/suggestion`, userId, undefined, { accept: 'text/event-stream' }),
    finalGrade: (answerId: string, body: unknown, userId: string | null = teacherId) =>
      request('PUT', `/answers/${answerId}/final-grade`, userId, body),
  }
}

async function waitFor(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) await delay(5)
  assert.ok(done(), 'timed out waiting for the grading listener')
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

async function json<T>(response: Response, status = 200): Promise<T> {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  return body as T
}

function parseEvents(text: string): { event: string; data: any }[] {
  return text.split('\n\n').filter(Boolean).map((block) => {
    const event = /^event: (.*)$/m.exec(block)?.[1] ?? 'message'
    const data = JSON.parse(/^data: (.*)$/m.exec(block)?.[1] ?? 'null')
    return { event, data }
  })
}

// ---- success ----

it('creates a pending suggestion for every short answer on submit, and queues it once', async (test) => {
  const api = await startApi(test)
  assert.deepEqual(api.queue.started, ['short-score'], 'the worker starts with the app')
  await api.submitAll()

  const written = api.gradeOf(api.answerOf(shortId, 0).id)
  assert.equal(written.aiStatus, 'pending')
  assert.equal(written.finalScore, null, 'the AI never sets the final score')
  const blank = api.gradeOf(api.answerOf(shortId, 1).id)
  assert.deepEqual([blank.aiStatus, blank.aiScore, blank.aiReason], ['ready', 0, 'No answer was given.'])
  assert.equal(api.gradeOf(api.answerOf(singleId, 0).id).aiStatus, null, 'QCM grades have no AI suggestion')
  assert.deepEqual(new Set(api.queue.enqueued), new Set([
    api.answerOf(shortId, 0).id, api.answerOf(shortId, 2).id, api.answerOf(notesId, 0).id,
  ]), 'blank answers are not sent to the AI')

  await api.submitAll()
  assert.equal(api.state.grades.length, api.answers.length, 'a repeated event does not add grades')
})

it('saves the AI suggestion from the queue worker without touching the final score', async (test) => {
  const api = await startApi(test)
  api.ai.results.set('Light becomes sugar.', { suggestedScore: 9, reason: '  Right idea.  ', confidence: 0.456 })
  api.ai.results.set('Plants eat light.', new AiServiceError('refused', 'This answer must be graded by hand.'))
  await api.submitAll()
  await api.runWorker()

  const grade = api.gradeOf(api.answerOf(shortId, 0).id)
  assert.deepEqual([grade.aiStatus, grade.aiScore, grade.aiReason, grade.aiConfidence, grade.finalScore],
    ['ready', 4, 'Right idea.', 0.46, null], 'score capped at the points, confidence rounded')
  const call = api.ai.calls.find((input) => input.studentAnswer === 'Light becomes sugar.')!
  assert.deepEqual(call, {
    question: 'Explain photosynthesis.',
    referenceAnswer: frozen[shortId]!.referenceAnswer,
    studentAnswer: 'Light becomes sugar.',
    gradingNotes: 'Accept "glucose".',
    maxScore: 4,
  })
  assert.ok(!JSON.stringify(api.ai.calls).includes('Amina'), 'no student name is sent to the AI (G7)')
  assert.equal(api.gradeOf(api.answerOf(shortId, 2).id).aiStatus, 'pending', 'a refused answer is left to the queue (give up → failed)')
})

it('marks the suggestion failed when the queue gives up, and skips answers no longer pending', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const [down, refused] = [api.answerOf(shortId, 0).id, api.answerOf(shortId, 2).id]

  // What AiJobQueue calls after the last try.
  await api.queue.handler!.onGiveUp(down, new AiServiceError('unavailable', 'down'))
  await api.queue.handler!.onGiveUp(refused, new AiServiceError('refused', 'injection'))
  assert.deepEqual([api.gradeOf(down).aiStatus, api.gradeOf(down).aiReason],
    ['failed', 'The AI was unavailable. Grade by hand or try again later.'])
  assert.deepEqual([api.gradeOf(refused).aiStatus, api.gradeOf(refused).aiReason], ['failed', 'This answer must be graded by hand.'])

  api.ai.calls.length = 0
  await api.queue.handler!.run(down, new AbortController().signal)
  assert.equal(api.ai.calls.length, 0, 'a failed suggestion is only retried on request')
})

it('lists the review queue: not yet confirmed first, then lowest confidence, with names and paging', async (test) => {
  const api = await startApi(test)
  api.ai.results.set('Light becomes sugar.', { suggestedScore: 3, reason: 'Good.', confidence: 0.9 })
  api.ai.results.set('Plants eat light.', { suggestedScore: 1, reason: 'Vague.', confidence: 0.3 })
  api.ai.results.set('Mitochondria', { suggestedScore: 2, reason: 'Exact.', confidence: 0.99 })
  await api.submitAll()
  await api.runWorker()
  Object.assign(api.gradeOf(api.answerOf(notesId, 0).id), { finalScore: 2, confirmedAt: new Date(), confirmedById: teacherId })

  const body = await json<ShortAnswerQueueResponse>(await api.queueList())
  assert.equal(body.exam.title, 'Biology midterm')
  assert.equal(body.aiAvailable, true)
  assert.equal(body.total, 4)
  assert.equal(body.shortAnswerCount, 4)
  assert.equal(body.reviewedCount, 1)
  assert.deepEqual(body.items.map((item) => [item.student.name, item.questionNumber, item.aiConfidence, item.lowConfidence]), [
    ['Sara Haddad', 1, 0.3, true],
    ['Amina Benali', 1, 0.9, false],
    ['Youssef Idrissi', 1, 1, false],
    ['Amina Benali', 3, 0.99, false],
  ])
  assert.equal(body.items[3]!.finalScore, 2)
  assert.equal(body.items[0]!.maxScore, 4)

  const toReview = await json<ShortAnswerQueueResponse>(await api.queueList(`?status=to_review&questionId=${shortId}`))
  assert.equal(toReview.total, 3)
  const reviewed = await json<ShortAnswerQueueResponse>(await api.queueList('?status=reviewed'))
  assert.deepEqual(reviewed.items.map((item) => item.questionId), [notesId])
  const page = await json<ShortAnswerQueueResponse>(await api.queueList('?offset=1&limit=2'))
  assert.deepEqual(page.items.map((item) => item.student.name), ['Amina Benali', 'Youssef Idrissi'])
  assert.equal(page.total, 4)
})

it('creates a missing grade when the queue is opened (answers submitted before US-35)', async (test) => {
  const api = await startApi(test)
  const body = await json<ShortAnswerQueueResponse>(await api.queueList())
  assert.equal(body.total, 4)
  assert.equal(api.state.grades.length, 4, 'only the short answers, not the QCM one')
  assert.ok(api.queue.enqueued.includes(api.answerOf(shortId, 0).id))
})

it('shows one answer with its reference, suggestion and who confirmed it', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  await api.runWorker()
  const answerId = api.answerOf(shortId, 0).id

  const body = await json<ShortAnswerGradingResponse>(await api.detail(answerId))
  assert.equal(body.answerId, answerId)
  assert.equal(body.answerText, 'Light becomes sugar.')
  assert.deepEqual(body.question, {
    id: shortId, number: 1, text: 'Explain photosynthesis.',
    referenceAnswer: frozen[shortId]!.referenceAnswer, gradingNotes: 'Accept "glucose".', points: 4,
  })
  assert.deepEqual(body.student, { id: studentIds[0], name: 'Amina Benali' })
  assert.deepEqual(body.suggestion, { status: 'ready', score: 3, reason: 'Mostly right.', confidence: 0.9 })
  assert.equal(body.finalScore, null)
  assert.equal(body.confirmedBy, null)
  assert.equal(body.aiAvailable, true)
})

it('accepts the suggestion or saves the teacher\'s own score, and records it in the audit log', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  await api.runWorker()
  const answerId = api.answerOf(shortId, 0).id

  const accepted = await json<ShortAnswerGradingResponse>(await api.finalGrade(answerId, { score: 3 }))
  assert.equal(accepted.finalScore, 3)
  assert.deepEqual(accepted.confirmedBy, { id: teacherId, name: 'Mme Alaoui' })
  assert.ok(accepted.confirmedAt)
  assert.equal(api.state.audits.at(-1)!.action, 'grading.short_answer_confirmed')
  assert.deepEqual((api.state.audits.at(-1)!.details as Record<string, unknown>).acceptedSuggestion, true)

  const changed = await json<ShortAnswerGradingResponse>(await api.finalGrade(answerId, { score: 2.5, comment: '  Say "glucose".  ' }))
  assert.equal(changed.finalScore, 2.5)
  assert.equal(changed.comment, 'Say "glucose".')
  assert.equal(changed.suggestion.score, 3, 'the suggestion is kept next to the final score')
  const details = api.state.audits.at(-1)!.details as Record<string, unknown>
  assert.deepEqual([details.previousFinalScore, details.finalScore, details.aiScore, details.acceptedSuggestion], [3, 2.5, 3, false])

  const cleared = await json<ShortAnswerGradingResponse>(await api.finalGrade(answerId, { score: 2.5, comment: '   ' }))
  assert.equal(cleared.comment, null)
})

it('lets the teacher grade by hand when there is no suggestion (AI down)', async (test) => {
  const api = await startApi(test)
  api.ai.available = false
  await api.submitAll()
  const answerId = api.answerOf(shortId, 2).id
  api.gradeOf(answerId).aiStatus = 'failed'
  api.gradeOf(answerId).aiReason = 'The AI was unavailable. Grade by hand or try again later.'

  const detail = await json<ShortAnswerGradingResponse>(await api.detail(answerId))
  assert.equal(detail.aiAvailable, false)
  assert.deepEqual([detail.suggestion.status, detail.suggestion.score], ['failed', null])

  const saved = await json<ShortAnswerGradingResponse>(await api.finalGrade(answerId, { score: 1.25 }))
  assert.equal(saved.finalScore, 1.25)
  assert.equal(api.gradeOf(answerId).aiStatus, 'failed', 'manual grading does not touch the suggestion')
  const pendingAnswer = api.answerOf(shortId, 0).id
  assert.equal((await api.finalGrade(pendingAnswer, { score: 0 })).status, 200, 'a pending suggestion does not block grading')
})

it('queues a new suggestion on request (JSON)', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  await api.runWorker()
  const answerId = api.answerOf(shortId, 0).id
  api.queue.enqueued.length = 0

  const body = await json<ShortAnswerGradingResponse>(await api.suggest(answerId))
  assert.deepEqual(body.suggestion, { status: 'pending', score: null, reason: null, confidence: null })
  assert.equal(api.gradeOf(answerId).aiStatus, 'pending')
  assert.deepEqual(api.queue.enqueued, [answerId])
  await assertError(await api.suggest(answerId), 409, 'CONFLICT')
})

it('streams a new suggestion and saves it when done', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 0).id
  api.gradeOf(answerId).aiStatus = 'failed'

  const response = await api.suggestStream(answerId)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/)
  const events = parseEvents(await response.text())
  assert.deepEqual(events.slice(0, 2), [
    { event: 'delta', data: { text: 'Mentions light ' } },
    { event: 'delta', data: { text: 'and sugar.' } },
  ])
  assert.equal(events[2]!.event, 'done')
  assert.deepEqual(events[2]!.data.suggestion, { status: 'ready', score: 3.5, reason: 'Mentions light and sugar.', confidence: 0.8 })
  assert.equal(api.gradeOf(answerId).finalScore, null)
  assert.equal(api.redis.values.has(`ai:stream:${answerId}`), false, 'the stream lock is released')
})

it('streams over a suggestion still in the queue, and the queue then leaves it alone', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 0).id
  assert.equal(api.gradeOf(answerId).aiStatus, 'pending')

  const events = parseEvents(await (await api.suggestStream(answerId)).text())
  assert.equal(events.at(-1)!.event, 'done')
  assert.equal(api.gradeOf(answerId).aiStatus, 'ready')
  await api.runWorker()
  assert.equal(api.gradeOf(answerId).aiReason, 'Mentions light and sugar.', 'the streamed reason is kept')
})

// ---- failure ----

it('answers 503 AI_UNAVAILABLE before streaming when the AI is down, and changes nothing', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 0).id
  api.gradeOf(answerId).aiStatus = 'failed'
  api.ai.available = false

  await assertError(await api.suggestStream(answerId), 503, 'AI_UNAVAILABLE')
  assert.equal(api.gradeOf(answerId).aiStatus, 'failed')
})

it('marks the suggestion failed when the stream breaks', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  await api.runWorker()
  const answerId = api.answerOf(shortId, 0).id
  api.ai.streamFails = true

  const events = parseEvents(await (await api.suggestStream(answerId)).text())
  assert.deepEqual(events.at(-1), {
    event: 'error',
    data: { code: 'AI_UNAVAILABLE', message: 'The AI was unavailable. Grade by hand or try again later.' },
  })
  assert.deepEqual([api.gradeOf(answerId).aiStatus, api.gradeOf(answerId).aiScore], ['failed', null])
})

it('grades a refused answer by hand and never sends it to the AI again', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  await api.runWorker()
  const answerId = api.answerOf(shortId, 0).id
  api.ai.results.set('Light becomes sugar.', new AiServiceError('refused', 'Possible prompt injection.'))

  const events = parseEvents(await (await api.suggestStream(answerId)).text())
  assert.deepEqual(events.at(-1), { event: 'error', data: { code: 'AI_REFUSED', message: 'This answer must be graded by hand.' } })
  assert.equal(api.gradeOf(answerId).aiStatus, 'failed')

  api.ai.calls.length = 0
  await assertError(await api.suggestStream(answerId), 422, 'AI_REFUSED')
  await assertError(await api.suggest(answerId), 422, 'AI_REFUSED')
  assert.equal(api.ai.calls.length, 0, 'a refused answer is never sent again (G9)')
  assert.equal(api.gradeOf(answerId).aiStatus, 'failed')
})

it('limits AI requests per teacher (429)', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 1).id // blank: ready, never pending in this test
  api.redis.values.set(`ai:rate:suggestion:${teacherId}`, '30')
  const response = await api.suggestStream(answerId)
  await assertError(response, 429, 'TOO_MANY_REQUESTS')
  assert.equal(response.headers.get('retry-after'), '42')
})

it('fills the short-answer part of the overview', async (test) => {
  const api = await startApi(test)
  api.ai.results.set('Plants eat light.', new AiServiceError('unavailable', 'down'))
  await api.submitAll()
  await api.runWorker()
  api.gradeOf(api.answerOf(shortId, 2).id).aiStatus = 'failed'
  Object.assign(api.gradeOf(api.answerOf(notesId, 0).id), { finalScore: 2, confirmedAt: new Date() })

  const body = await json<Record<string, unknown>>(await api.overview())
  assert.deepEqual(
    [body.shortAnswerQuestionCount, body.shortAnswerCount, body.reviewedShortAnswerCount, body.pendingSuggestionCount, body.failedSuggestionCount, body.aiAvailable],
    [2, 4, 1, 0, 1, true],
  )
})

// ---- 422 ----

it('validates the final grade', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 0).id
  const cases: unknown[] = [
    {}, { score: -1 }, { score: 4.01 }, { score: 1.234 }, { score: '3' }, { score: null },
    { score: 1, comment: 'x'.repeat(2001) }, { score: 1, comment: 5 }, { score: 1, extra: true },
  ]
  for (const body of cases) {
    const error = await assertError(await api.finalGrade(answerId, body), 422, 'VALIDATION_FAILED')
    assert.ok(error.fieldErrors, `${JSON.stringify(body)} → ${JSON.stringify(error)}`)
  }
  assert.equal(api.gradeOf(answerId).finalScore, null)
  assert.deepEqual(api.state.audits, [])
})

it('validates ids and the queue query', async (test) => {
  const api = await startApi(test)
  for (const query of ['?limit=0', '?limit=101', '?offset=-1', '?offset=x', '?status=done', '?questionId=nope', '?extra=1']) {
    await assertError(await api.queueList(query), 422, 'VALIDATION_FAILED')
  }
  await assertError(await api.queueList(`?questionId=${singleId}`), 404, 'NOT_FOUND')
  await assertError(await api.detail('not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.suggest('not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.finalGrade('not-a-uuid', { score: 1 }), 422, 'VALIDATION_FAILED')
})

// ---- 401 / 403 / 404 ----

it('requires a signed-in exam owner on every short-answer route', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 0).id
  const calls = [
    (user: string | null) => api.queueList('', user),
    (user: string | null) => api.detail(answerId, user),
    (user: string | null) => api.suggest(answerId, user),
    (user: string | null) => api.suggestStream(answerId, user),
    (user: string | null) => api.finalGrade(answerId, { score: 1 }, user),
  ]
  for (const call of calls) {
    await assertError(await call(null), 401, 'UNAUTHENTICATED')
    await assertError(await call(studentId), 403, 'FORBIDDEN')
    await assertError(await call(adminId), 403, 'FORBIDDEN')
    await assertError(await call(otherTeacherId), 404, 'NOT_FOUND')
  }
  for (const id of [randomUUID(), api.answerOf(singleId, 0).id]) {
    await assertError(await api.detail(id), 404, 'NOT_FOUND')
    await assertError(await api.finalGrade(id, { score: 1 }), 404, 'NOT_FOUND')
  }
  api.state.unsubmitted.add(attemptIds[0]!)
  await assertError(await api.detail(answerId), 404, 'NOT_FOUND')
  assert.deepEqual(api.state.audits, [])
})

// ---- 409 ----

for (const status of ['results_published', 'cancelled', 'published'] as const) {
  it(`refuses to change a short-answer score or suggestion when the exam is ${status}`, async (test) => {
    const api = await startApi(test, { status })
    const answerId = api.answerOf(shortId, 1).id
    await assertError(await api.finalGrade(answerId, { score: 1 }), 409, 'CONFLICT')
    await assertError(await api.suggest(answerId), 409, 'CONFLICT')
    assert.equal((await api.detail(answerId)).status, 200, 'reading stays allowed')
    assert.deepEqual(api.state.audits, [])
  })
}

it('refuses changes in a suspended organization', async (test) => {
  const api = await startApi(test, { suspended: true })
  await api.submitAll()
  const answerId = api.answerOf(shortId, 1).id
  await assertError(await api.finalGrade(answerId, { score: 1 }), 409, 'ORGANIZATION_SUSPENDED')
  await assertError(await api.suggest(answerId), 409, 'ORGANIZATION_SUSPENDED')
  assert.equal((await api.detail(answerId)).status, 200)
})

it('refuses a second stream on the same answer while one runs', async (test) => {
  const api = await startApi(test)
  await api.submitAll()
  const answerId = api.answerOf(shortId, 1).id
  api.redis.values.set(`ai:stream:${answerId}`, otherTeacherId)
  await assertError(await api.suggestStream(answerId), 409, 'CONFLICT')
})
