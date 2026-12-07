import 'reflect-metadata'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it, type TestContext } from 'node:test'
import { Global, Module, ValidationPipe } from '@nestjs/common'
import { APP_GUARD, NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { StudentResultDetail, StudentResultPublished, StudentResultSummary } from '@evalune/contracts'
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter'
import { validationExceptionFactory } from '../../src/common/validation/validation-exception.factory'
import type { ExamStatus } from '../../src/generated/prisma/client'
import { PrismaService } from '../../src/prisma/prisma.service'
import { AuthGuard } from '../../src/modules/access-control/guards/auth.guard'
import { RolesGuard } from '../../src/modules/access-control/guards/roles.guard'
import { SessionService } from '../../src/modules/auth/session/session.service'
import { StudentResultsController } from '../../src/modules/grading/student-results.controller'
import { StudentResultsService } from '../../src/modules/grading/student-results.service'
import { ExamSessionsService } from '../../src/modules/exam-sessions/exam-sessions.service'
import { ExamsService } from '../../src/modules/exams/exams.service'
import { GradingDataService } from '../../src/modules/grading/grading-data'
import { InvitationsService } from '../../src/modules/invitations/invitations.service'
import { OrganizationsService } from '../../src/modules/organizations/organizations.service'
import { UsersService } from '../../src/modules/users/users.service'
import type { Request } from 'express'

const studentId: string = randomUUID()
const otherStudentId: string = randomUUID()
const teacherId: string = randomUUID()
const adminId: string = randomUUID()

// Exams: A published with corrections, D published score_only, P pending (in review), C cancelled exam,
// X published but the student's attempt was cancelled, N the student never submitted, O only the other student took.
const exams: Record<'A' | 'D' | 'P' | 'C' | 'X' | 'N' | 'O', string> = {
  A: randomUUID(), D: randomUUID(), P: randomUUID(), C: randomUUID(), X: randomUUID(), N: randomUUID(), O: randomUUID(),
}
const q1 = randomUUID()
const q2 = randomUUID()
const q3 = randomUUID()
const frozen = {
  [q1]: { type: 'qcm_single', text: 'Capital of Morocco?', options: [{ id: 'a', text: 'Rabat' }, { id: 'b', text: 'Fes' }], correctOptionIds: ['a'], partialCredit: false, points: 1 },
  [q2]: { type: 'qcm_multiple', text: 'Primes?', options: [{ id: 'a', text: '2' }, { id: 'b', text: '3' }], correctOptionIds: ['a', 'b'], partialCredit: true, points: 2 },
  [q3]: { type: 'short', text: 'Explain photosynthesis.', options: [], correctOptionIds: [], partialCredit: false, points: 4, referenceAnswer: 'Light becomes chemical energy.', gradingNotes: 'Mention light.' },
}

const decimal = (value: number) => ({ toNumber: () => value })
const submittedAt = new Date('2026-10-01T10:00:00.000Z')
const publishedAt = new Date('2026-10-05T08:00:00.000Z')

interface Options {
  /** Make every database read fail. */
  databaseDown?: boolean
}

async function startApi(test: TestContext, options: Options = {}) {
  const exam = (id: string, title: string, status: ExamStatus, resultsVisibility = 'score_and_corrections') => ({
    id, title, status, resultsVisibility, type: 'remote', ownerId: teacherId, organizationId: randomUUID(), group: null,
    windowStartsAt: new Date('2026-10-01T09:00:00.000Z'), windowEndsAt: new Date('2026-10-01T11:00:00.000Z'),
  })
  const examRows = new Map([
    [exams.A, exam(exams.A, 'Biology midterm', 'results_published')],
    [exams.D, exam(exams.D, 'Geography quiz', 'results_published', 'score_only')],
    [exams.P, exam(exams.P, 'Chemistry test', 'in_review')],
    [exams.C, exam(exams.C, 'Physics test', 'cancelled')],
    [exams.X, exam(exams.X, 'History test', 'results_published')],
    [exams.N, exam(exams.N, 'Maths test', 'closed')],
    [exams.O, exam(exams.O, 'Art test', 'results_published')],
  ])

  const attempt = (examId: string, student: string, submitted: Date | null) => ({ id: randomUUID(), examId, studentId: student, submittedAt: submitted })
  const attempts = {
    A: attempt(exams.A, studentId, submittedAt),
    D: attempt(exams.D, studentId, submittedAt),
    P: attempt(exams.P, studentId, submittedAt),
    C: attempt(exams.C, studentId, submittedAt),
    X: attempt(exams.X, studentId, submittedAt),
    N: attempt(exams.N, studentId, null),
    O: attempt(exams.O, otherStudentId, submittedAt),
    otherOnA: attempt(exams.A, otherStudentId, submittedAt),
  }
  const result = (totalScore: number, maxScore: number, penaltyPoints: number, finalScore: number, cancelled = false) => ({
    totalScore: decimal(totalScore), maxScore: decimal(maxScore), penaltyPoints: decimal(penaltyPoints), finalScore: decimal(finalScore), cancelled, publishedAt,
  })
  const results = new Map([
    [attempts.A.id, result(4, 5, 1, 3)],
    [attempts.D.id, result(3, 7, 0, 3)],
    [attempts.X.id, result(5, 7, 0, 0, true)],
    [attempts.O.id, result(7, 7, 0, 7)],
    [attempts.otherOnA.id, result(5, 5, 0, 5)],
  ])

  // A uses a question pool: q3 then q1 (q2 not drawn), q1's options shown b, a. D has no attempt_questions rows.
  const attemptQuestions = [
    { attemptId: attempts.A.id, position: 1, optionOrder: [], examQuestion: { questionId: q3 } },
    { attemptId: attempts.A.id, position: 2, optionOrder: ['b', 'a'], examQuestion: { questionId: q1 } },
  ]
  const answers = [
    { attemptId: attempts.A.id, questionId: q1, selectedOptionIds: ['a'], text: null },
    { attemptId: attempts.A.id, questionId: q3, selectedOptionIds: [], text: 'Plants use light.' },
    { attemptId: attempts.D.id, questionId: q1, selectedOptionIds: ['b'], text: null },
    { attemptId: attempts.D.id, questionId: q3, selectedOptionIds: [], text: 'Sun energy.' },
    { attemptId: attempts.otherOnA.id, questionId: q1, selectedOptionIds: ['a'], text: null },
  ]
  // Every grade carries AI fields and an automatic score: none of them may reach a student.
  const grade = (attemptId: string, questionId: string, finalScore: number, comment: string | null) => ({
    attemptId, questionId, finalScore: decimal(finalScore), comment,
    autoScore: decimal(9), aiScore: decimal(8), aiReason: 'AI SECRET REASON', aiConfidence: decimal(0.42), aiStatus: 'ready',
  })
  const grades = [
    grade(attempts.A.id, q1, 1, null),
    grade(attempts.A.id, q3, 3, 'Good, but name the chlorophyll.'),
    grade(attempts.D.id, q1, 0, null),
    grade(attempts.D.id, q3, 3, 'HIDDEN COMMENT'),
    grade(attempts.otherOnA.id, q1, 1, 'OTHER STUDENT COMMENT'),
  ]

  const reads: { table: string; select?: unknown }[] = []
  const read = <T>(table: string, value: T, select?: unknown): Promise<T> => {
    reads.push({ table, select })
    if (options.databaseDown) return Promise.reject(new Error('database unavailable'))
    return Promise.resolve(value)
  }

  const prisma = {
    attempt: {
      findMany: ({ where }: { where: { studentId: string } }) =>
        read('attempt', Object.values(attempts).filter((row) => row.studentId === where.studentId && row.submittedAt !== null)),
      findUnique: ({ where }: { where: { examId_studentId: { examId: string; studentId: string } } }) => {
        const { examId, studentId: student } = where.examId_studentId
        return read('attempt', Object.values(attempts).find((item) => item.examId === examId && item.studentId === student) ?? null)
      },
    },
    exam: {
      findUnique: ({ where }: { where: { id: string } }) => read('exam', examRows.get(where.id) ?? null),
      findMany: ({ where }: { where: { id: { in: string[] } } }) =>
        read('exam', where.id.in.flatMap((id) => (examRows.has(id) ? [examRows.get(id)!] : []))),
    },
    attemptResult: {
      findMany: ({ where }: { where: { attemptId: { in: string[] } } }) =>
        read('attemptResult', [...results].filter(([id]) => where.attemptId.in.includes(id)).map(([attemptId, row]) => ({ attemptId, ...row }))),
    },
    examQuestion: {
      findMany: ({ where }: { where: { examId: string } }) =>
        read('examQuestion', [q1, q2, q3].map((questionId, position) => ({ examId: where.examId, questionId, position, frozen: frozen[questionId] }))),
    },
    attemptQuestion: {
      findMany: ({ where }: { where: { attemptId: string } }) => read('attemptQuestion', attemptQuestions.filter((row) => row.attemptId === where.attemptId)),
    },
    answer: {
      // ExamSessionsService.listAnswers: the exam's submitted answers to these questions.
      findMany: ({ where }: { where: { questionId: { in: string[] } } }) =>
        read('answer', answers.filter((row) => where.questionId.in.includes(row.questionId))),
    },
    answerGrade: {
      // Returns whole rows on purpose: the service must pick its fields itself.
      findMany: ({ where, select }: { where: { attemptId: string }; select: unknown }) =>
        read('answerGrade', grades.filter((row) => row.attemptId === where.attemptId), select),
    },
  }

  @Global()
  @Module({ providers: [{ provide: PrismaService, useValue: prisma }], exports: [PrismaService] })
  class TestPersistenceModule {}

  @Module({
    imports: [TestPersistenceModule],
    controllers: [StudentResultsController],
    providers: [
      StudentResultsService,
      // GradingDataService reads the frozen questions through ExamsService; ExamSessionsService gives the answers; InvitationsService is not used here.
      GradingDataService,
      { provide: ExamsService, useValue: Object.assign(Object.create(ExamsService.prototype) as ExamsService, { prisma }) },
      { provide: ExamSessionsService, useValue: Object.assign(Object.create(ExamSessionsService.prototype) as ExamSessionsService, { prisma }) },
      { provide: InvitationsService, useValue: {} },
      { provide: OrganizationsService, useValue: { getNames: async (ids: string[]) => new Map(ids.map((id) => [id, 'Lycée Test'])) } },
      RolesGuard,
      { provide: APP_GUARD, useClass: AuthGuard },
      { provide: SessionService, useValue: {
        endIfRevoked: async () => false,
        getSessionUser: async (req: Request) => (req.headers['x-test-user'] ? { userId: req.headers['x-test-user'] } : null),
      } },
      { provide: UsersService, useValue: {
        getAccessProfile: async (userId: string) => ({
          role: userId === adminId ? 'admin' : userId === teacherId ? 'teacher' : 'student',
          status: 'active',
          emailVerified: true,
          onboarded: true,
          deleted: false,
        }),
        getSummaries: async (ids: string[]) => ids.map((id) => ({ id, name: id === teacherId ? 'Dr. Amara Okafor' : 'Someone' })),
      } },
    ],
  })
  class TestModule {}

  const app = await NestFactory.create<NestExpressApplication>(TestModule, { logger: false, abortOnError: false })
  test.after(() => app.close())
  app.setGlobalPrefix('api/v1')
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, exceptionFactory: validationExceptionFactory }))
  app.useGlobalFilters(new HttpExceptionFilter())
  await app.listen(0, '127.0.0.1')
  const url = await app.getUrl()

  const get = (path: string, userId: string | null) =>
    fetch(`${url}/api/v1/students/me/results${path}`, { headers: { ...(userId && { 'x-test-user': userId }) } })

  return {
    reads,
    attempts,
    list: (userId: string | null = studentId) => get('', userId),
    detail: (examId: string, userId: string | null = studentId) => get(`/${examId}`, userId),
    report: (examId: string, userId: string | null = studentId) => get(`/${examId}/report.pdf`, userId),
  }
}

async function assertError(response: Response, status: number, code: string) {
  const body = await response.json()
  assert.equal(response.status, status, JSON.stringify(body))
  assert.equal(body.code, code)
  return body
}

/** Every key anywhere in a JSON value. */
function keysOf(value: unknown, keys = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((item) => keysOf(item, keys))
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      keys.add(key)
      keysOf(item, keys)
    }
  }
  return keys
}

const FORBIDDEN_KEYS = ['aiScore', 'aiReason', 'aiConfidence', 'aiStatus', 'autoScore', 'studentId', 'attemptId', 'gradingNotes']

function assertNoInternals(body: unknown) {
  const keys = keysOf(body)
  for (const key of FORBIDDEN_KEYS) assert.ok(!keys.has(key), `${key} must never reach a student`)
  const text = JSON.stringify(body)
  assert.ok(!text.includes('AI SECRET REASON'))
  assert.ok(!text.includes('OTHER STUDENT COMMENT'))
}

it('lists every exam the student submitted: a score only once published', async (test) => {
  const api = await startApi(test)
  const response = await api.list()
  assert.equal(response.status, 200)
  const body: StudentResultSummary[] = await response.json()
  const row = (examId: string) => body.find((item) => item.exam.id === examId)

  assert.deepEqual(body.map((item) => item.exam.id).sort(), [exams.A, exams.D, exams.P, exams.C, exams.X].sort())
  assert.equal(row(exams.N), undefined, 'never submitted: not listed')
  assert.equal(row(exams.O), undefined, 'another student\'s exam: not listed')

  assert.equal(row(exams.A)!.state, 'published')
  assert.deepEqual(row(exams.A)!.score, { totalScore: 4, maxScore: 5, penaltyPoints: 1, finalScore: 3, cancelled: false, publishedAt: publishedAt.toISOString() })
  assert.deepEqual([row(exams.P)!.state, row(exams.P)!.score], ['pending', null])
  assert.deepEqual([row(exams.C)!.state, row(exams.C)!.score], ['not_published', null])
  assert.equal(row(exams.X)!.score!.cancelled, true)
  assertNoInternals(body)
})

it('shows the published score and the per-question correction (score_and_corrections)', async (test) => {
  const api = await startApi(test)
  const response = await api.detail(exams.A)
  assert.equal(response.status, 200)
  const body = (await response.json()) as StudentResultPublished

  assert.equal(body.state, 'published')
  assert.equal(body.visibility, 'score_and_corrections')
  assert.equal(body.teacherName, 'Dr. Amara Okafor')
  assert.equal(body.score.finalScore, 3)
  // Question pool: only the drawn questions, in the attempt's order, with the student's option order.
  assert.deepEqual(body.questions.map((question) => [question.number, question.questionId, question.score, question.points]), [
    [1, q3, 3, 4],
    [2, q1, 1, 1],
  ])
  const [short, choice] = body.questions
  assert.equal(short!.answerText, 'Plants use light.')
  assert.equal(short!.referenceAnswer, 'Light becomes chemical energy.')
  assert.equal(short!.comment, 'Good, but name the chlorophyll.')
  assert.deepEqual(choice!.options.map((option) => option.id), ['b', 'a'])
  assert.deepEqual(choice!.selectedOptionIds, ['a'])
  assert.deepEqual(choice!.correctOptionIds, ['a'])
  assertNoInternals(body)
})

it('reads only the final score and the comment of each grade', async (test) => {
  const api = await startApi(test)
  await api.detail(exams.A)
  const gradeRead = api.reads.find((item) => item.table === 'answerGrade')!
  assert.deepEqual(Object.keys(gradeRead.select as object).sort(), ['comment', 'finalScore', 'questionId'])
})

it('hides the key, the reference answer and the comment with score_only', async (test) => {
  const api = await startApi(test)
  const body = (await (await api.detail(exams.D)).json()) as StudentResultPublished
  assert.equal(body.visibility, 'score_only')
  // No attempt_questions rows: every exam question, in exam order; q2 unanswered counts 0.
  assert.deepEqual(body.questions.map((question) => [question.questionId, question.score]), [[q1, 0], [q2, 0], [q3, 3]])
  assert.deepEqual(body.questions[0]!.selectedOptionIds, ['b'], 'the student still sees their own answer')
  assert.equal(body.questions[2]!.answerText, 'Sun energy.')
  const keys = keysOf(body)
  for (const key of ['correctOptionIds', 'referenceAnswer', 'comment']) assert.ok(!keys.has(key), `${key} is hidden with score_only`)
  const text = JSON.stringify(body)
  assert.ok(!text.includes('HIDDEN COMMENT'))
  assert.ok(!text.includes('Light becomes chemical energy.'))
  assertNoInternals(body)
})

it('shows a state only before publication, and reads no grade, question or key', async (test) => {
  const api = await startApi(test)
  for (const [examId, state] of [[exams.P, 'pending'], [exams.C, 'not_published']] as const) {
    const response = await api.detail(examId)
    assert.equal(response.status, 200)
    const body: StudentResultDetail = await response.json()
    assert.deepEqual(Object.keys(body).sort(), ['exam', 'state', 'submittedAt'])
    assert.equal(body.state, state)
  }
  assert.deepEqual([...new Set(api.reads.map((item) => item.table))].sort(), ['attempt', 'attemptResult', 'exam'])
})

it('shows a cancelled attempt as final 0 with no per-question list', async (test) => {
  const api = await startApi(test)
  const body = (await (await api.detail(exams.X)).json()) as StudentResultPublished
  assert.equal(body.state, 'published')
  assert.deepEqual([body.score.cancelled, body.score.finalScore], [true, 0])
  assert.deepEqual(body.questions, [])
  assert.ok(!api.reads.some((item) => item.table === 'answerGrade'))
})

it('answers 404 for another student\'s exam, an exam never submitted and an unknown exam', async (test) => {
  const api = await startApi(test)
  for (const examId of [exams.O, exams.N, randomUUID()]) {
    await assertError(await api.detail(examId), 404, 'NOT_FOUND')
    await assertError(await api.report(examId), 404, 'NOT_FOUND')
  }
  // The other student opening exam A sees their own result, never this student's.
  const other = (await (await api.detail(exams.A, otherStudentId)).json()) as StudentResultPublished
  assert.equal(other.score.finalScore, 5)
  assert.deepEqual(other.questions.map((question) => question.questionId), [q1, q2, q3])
})

it('sends the PDF report only once published', async (test) => {
  const api = await startApi(test)
  const response = await api.report(exams.A)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/pdf')
  assert.equal(response.headers.get('content-disposition'), 'attachment; filename="result-biology-midterm.pdf"')
  assert.match(response.headers.get('cache-control') ?? '', /no-store/)
  const bytes = Buffer.from(await response.arrayBuffer())
  assert.equal(bytes.subarray(0, 5).toString('latin1'), '%PDF-')

  assert.equal((await api.report(exams.D)).status, 200)
  assert.equal((await api.report(exams.X)).status, 200, 'a cancelled attempt still gets its report')
  await assertError(await api.report(exams.P), 404, 'NOT_FOUND')
  await assertError(await api.report(exams.C), 404, 'NOT_FOUND')
})

it('validates the exam id', async (test) => {
  const api = await startApi(test)
  await assertError(await api.detail('not-a-uuid'), 422, 'VALIDATION_FAILED')
  await assertError(await api.report('not-a-uuid'), 422, 'VALIDATION_FAILED')
  assert.equal(api.reads.length, 0)
})

it('lets only a signed-in student read results', async (test) => {
  const api = await startApi(test)
  for (const call of [() => api.list(null), () => api.detail(exams.A, null), () => api.report(exams.A, null)]) {
    await assertError(await call(), 401, 'UNAUTHENTICATED')
  }
  for (const userId of [teacherId, adminId]) {
    await assertError(await api.list(userId), 403, 'FORBIDDEN')
    await assertError(await api.detail(exams.A, userId), 403, 'FORBIDDEN')
    await assertError(await api.report(exams.A, userId), 403, 'FORBIDDEN')
  }
  assert.equal(api.reads.length, 0)
})

it('answers a plain 500 without details when the database fails', async (test) => {
  const api = await startApi(test, { databaseDown: true })
  for (const response of [await api.list(), await api.detail(exams.A), await api.report(exams.A)]) {
    const body = await assertError(response, 500, 'INTERNAL_ERROR')
    assert.ok(!JSON.stringify(body).includes('database unavailable'))
  }
})
