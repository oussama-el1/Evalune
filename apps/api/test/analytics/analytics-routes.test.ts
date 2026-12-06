import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it } from 'node:test'
import type { AnalyticsExamSummary, ExamAnalyticsResponse } from '@evalune/contracts'
import {
  adminId,
  assertError,
  draftExamId,
  earlierExamId,
  examId,
  otherTeacherExamId,
  otherTeacherId,
  questionIds,
  startApi,
  studentId,
  teacherId,
} from './analytics-test-app'

async function analytics(response: Response): Promise<ExamAnalyticsResponse> {
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  return body
}

it('lists the teacher\'s closed exams with live (provisional) averages, newest first', async (test) => {
  const api = await startApi(test)
  const response = await api.index()
  assert.equal(response.status, 200)
  const body: AnalyticsExamSummary[] = await response.json()
  assert.deepEqual(
    body.map((exam) => [exam.id, exam.submittedCount, exam.studentCount, exam.averagePercent, exam.passRate, exam.provisional]),
    [
      [examId, 6, 9, 68.6, 60, true],
      [earlierExamId, 1, 1, 50, 100, true],
    ],
    'the draft exam and the other teacher\'s exam are not listed',
  )
  assert.deepEqual(await (await api.index('', otherTeacherId)).json().then((rows: AnalyticsExamSummary[]) => rows.map((row) => row.id)), [otherTeacherExamId])
})

it('leaves out archived exams and the schools the teacher left', async (test) => {
  const api = await startApi(test)
  const ids = async () => ((await (await api.index()).json()) as AnalyticsExamSummary[]).map((exam) => exam.id)
  api.state.exams.find((exam) => exam.id === earlierExamId)!.archivedAt = new Date()
  assert.deepEqual(await ids(), [examId])
  api.state.leftSchool.add(teacherId)
  assert.deepEqual(await ids(), [])
})

it('filters the index by group (any case) and date', async (test) => {
  const api = await startApi(test)
  const ids = async (query: string) => ((await (await api.index(query)).json()) as AnalyticsExamSummary[]).map((exam) => exam.id)
  assert.deepEqual(await ids('?group=bio%20214'), [examId, earlierExamId])
  assert.deepEqual(await ids('?group=Chemistry'), [])
  assert.deepEqual(await ids('?from=2026-10-15'), [examId])
  assert.deepEqual(await ids('?to=2026-10-10'), [earlierExamId])
  assert.deepEqual(await ids('?from=2026-10-01&to=2026-10-01'), [earlierExamId], 'dates are inclusive')
})

it('computes the exam statistics from live grades before publication', async (test) => {
  const api = await startApi(test)
  const body = await analytics(await api.examAnalytics())

  assert.equal(body.provisional, true)
  assert.equal(body.passRatio, 0.5)
  assert.deepEqual(body.filters, { attempts: 'all' })
  assert.deepEqual(body.kpis, {
    includedCount: 5, // the cancelled attempt is left out by default
    submittedCount: 6,
    studentCount: 9,
    averageScore: 4.8,
    averageMaxScore: 7,
    averagePercent: 68.6,
    medianPercent: 71.4,
    lowestPercent: 42.9,
    highestPercent: 100,
    passRate: 60,
    passRateDelta: -40, // vs the earlier quiz of the same group (100%)
    averageTimeMinutes: 30,
    alertCount: 2,
    attemptsWithAlerts: 1,
  })
  assert.deepEqual(body.distribution.map((band) => band.count), [0, 0, 0, 0, 2, 0, 0, 1, 1, 1])

  const [first, , third] = body.questions
  assert.deepEqual(
    { id: first!.questionId, given: first!.givenCount, answered: first!.answeredCount, average: first!.averageScore, correct: first!.correctRate, discrimination: first!.discrimination },
    { id: questionIds.q1, given: 5, answered: 5, average: 0.6, correct: 60, discrimination: 1 },
  )
  assert.equal(third!.answeredCount, 4, 'a blank short answer does not count as answered')
  assert.equal(third!.correctRate, 20)

  assert.deepEqual(body.trend.map((point) => [point.examId, point.averagePercent, point.runningAveragePercent, point.current]), [
    [earlierExamId, 50, 50, false],
    [examId, 68.6, 59.3, true],
  ])
})

it('uses the published results once they exist', async (test) => {
  const api = await startApi(test, { published: true })
  const body = await analytics(await api.examAnalytics())
  assert.equal(body.provisional, false)
  // The frozen row of attempt 1 says 4/7 (57%), not the live 3/7: published numbers never move (G2).
  assert.equal(body.kpis.passRate, 80)
  assert.equal(body.exam.status, 'results_published')
})

it('changes the numbers with the attempts filter', async (test) => {
  const api = await startApi(test)
  const withoutFlagged = await analytics(await api.examAnalytics('?attempts=exclude_flagged'))
  assert.equal(withoutFlagged.kpis.includedCount, 4)
  assert.equal(withoutFlagged.kpis.passRate, 50)
  assert.equal(withoutFlagged.kpis.highestPercent, 85.7)

  const withCancelled = await analytics(await api.examAnalytics('?attempts=include_cancelled'))
  assert.equal(withCancelled.kpis.includedCount, 6)
  assert.equal(withCancelled.kpis.lowestPercent, 0)
  assert.equal(withCancelled.kpis.passRate, 50)
  assert.equal(withCancelled.distribution[0]!.count, 1)
})

it('limits the trend with the date filter but always keeps this exam', async (test) => {
  const api = await startApi(test)
  const body = await analytics(await api.examAnalytics('?from=2026-10-10'))
  assert.deepEqual(body.trend.map((point) => point.examId), [examId])
  assert.equal(body.kpis.passRateDelta, null, 'no earlier exam in range')
  assert.deepEqual(body.filters, { from: '2026-10-10', attempts: 'all' })
})

it('refuses invalid filters and ids with 422', async (test) => {
  const api = await startApi(test)
  const field = async (response: Response, name: string) => {
    const body = await assertError(response, 422, 'VALIDATION_FAILED')
    assert.ok(body.fieldErrors?.[name], JSON.stringify(body))
  }
  await field(await api.examAnalytics('?from=2026-02-30'), 'from')
  await field(await api.examAnalytics('?from=20261001'), 'from')
  await field(await api.examAnalytics('?from=2026-10-20&to=2026-10-01'), 'to')
  await field(await api.examAnalytics('?attempts=everyone'), 'attempts')
  await field(await api.index(`?group=${'x'.repeat(121)}`), 'group')
  await assertError(await api.index('?sort=desc'), 422, 'VALIDATION_FAILED')
  await assertError(await api.examAnalytics('', undefined, 'not-a-uuid'), 422, 'VALIDATION_FAILED')
})

it('is for the exam owner only: 401, 403 and 404', async (test) => {
  const api = await startApi(test)
  await assertError(await api.index('', null), 401, 'UNAUTHENTICATED')
  await assertError(await api.examAnalytics('', null), 401, 'UNAUTHENTICATED')
  await assertError(await api.index('', studentId), 403, 'FORBIDDEN')
  await assertError(await api.index('', adminId), 403, 'FORBIDDEN')
  await assertError(await api.examAnalytics('', studentId), 403, 'FORBIDDEN')
  await assertError(await api.examAnalytics('', adminId), 403, 'FORBIDDEN')
  await assertError(await api.examAnalytics('', otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.examAnalytics('', undefined, randomUUID()), 404, 'NOT_FOUND')
})

it('has no statistics before the exam is closed (409)', async (test) => {
  const api = await startApi(test)
  await assertError(await api.examAnalytics('', undefined, draftExamId), 409, 'CONFLICT')
})

it('gives Member 4 platform-wide counts without names', async (test) => {
  const api = await startApi(test, { published: true })
  const stats = await api.analytics.platformStatistics()
  assert.deepEqual(stats.examCountByStatus, { closed: 2, results_published: 1, draft: 1 })
  assert.equal(stats.submittedAttemptCount, 7)
  assert.equal(stats.publishedResultCount, 6)
  // Not cancelled: 6, 4, 7, 3, 5 out of 7 → mean 71.4%.
  assert.equal(stats.averagePublishedPercent, 71.4)
  assert.ok(!JSON.stringify(stats).includes('Genetics'))
})

it('answers a plain 500 when the database fails', async (test) => {
  const api = await startApi(test)
  const prisma = (api.analytics as unknown as { prisma: { attemptResult: { findMany: () => Promise<never> } } }).prisma
  prisma.attemptResult.findMany = async () => { throw new Error('database down') }
  const response = await api.examAnalytics()
  assert.equal(response.status, 500)
  const body = await response.json()
  assert.ok(!JSON.stringify(body).includes('database down'), 'no internal detail leaks')
})
