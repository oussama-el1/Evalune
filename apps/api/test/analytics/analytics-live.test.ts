// Owner: Member 3
// GET /analytics/live (Server-Sent Events): which exam's numbers changed, filtered by owner for teachers.
import assert from 'node:assert/strict'
import { it } from 'node:test'
import type { AnalyticsLiveEvent } from '@evalune/contracts'
import { ATTEMPT_SUBMITTED } from '../../src/common/events'
import { SCORES_CHANGED } from '../../src/modules/grading/grading-events'
import { LIVE_COALESCE_MS } from '../../src/modules/analytics/analytics-live.service'
import { adminId, assertError, examId, otherTeacherExamId, otherTeacherId, startApi, studentId, teacherId } from './analytics-test-app'

interface SseEvent { event: string; data: string }

/** Opens the stream as `userId` and collects its events until `close()`. */
async function openStream(url: string, userId: string) {
  const controller = new AbortController()
  const response = await fetch(`${url}/api/v1/analytics/live`, { headers: { 'x-test-user': userId }, signal: controller.signal })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type') ?? '', /text\/event-stream/)
  assert.equal(response.headers.get('x-accel-buffering'), 'no')
  const events: SseEvent[] = []
  const waiting: { test: (event: SseEvent) => boolean; resolve: (event: SseEvent) => void }[] = []
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let markEnded: () => void = () => {}
  const ended = new Promise<void>((resolve) => { markEnded = resolve })
  void (async () => {
    let buffer = ''
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) return markEnded()
        buffer += value
        let end: number
        while ((end = buffer.indexOf('\n\n')) >= 0) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          const event = block.match(/^event: (.*)$/m)?.[1]
          const data = block.match(/^data: (.*)$/m)?.[1]
          if (!event || data === undefined) continue
          const parsed = { event, data }
          events.push(parsed)
          for (const waiter of waiting.splice(0)) {
            if (waiter.test(parsed)) waiter.resolve(parsed)
            else waiting.push(waiter)
          }
        }
      }
    } catch {
      // aborted
    }
  })()
  const next = (test: (event: SseEvent) => boolean) =>
    new Promise<SseEvent>((resolve) => {
      const found = events.find(test)
      if (found) resolve(found)
      else waiting.push({ test, resolve })
    })
  return { events, next, ended, close: () => controller.abort() }
}

const changedFor = (id: string) => (event: SseEvent) => event.event === 'changed' && (JSON.parse(event.data) as AnalyticsLiveEvent).examId === id

it('tells a teacher only about their own exams, and an admin about every exam', async (test) => {
  const api = await startApi(test)
  const teacher = await openStream(api.url, teacherId)
  const other = await openStream(api.url, otherTeacherId)
  const admin = await openStream(api.url, adminId)
  test.after(() => { teacher.close(); other.close(); admin.close() })
  await Promise.all([teacher, other, admin].map((stream) => stream.next((event) => event.event === 'ready')))

  api.events.emit(ATTEMPT_SUBMITTED, { examId, attemptId: 'a', studentId, submittedAt: new Date(), reason: 'student', answers: [] })
  api.live.changed(otherTeacherExamId, 'integrity_alert')

  const mine = JSON.parse((await teacher.next(changedFor(examId))).data) as AnalyticsLiveEvent
  assert.equal(mine.reason, 'attempt_submitted')
  await other.next(changedFor(otherTeacherExamId))
  await admin.next(changedFor(examId))
  await admin.next(changedFor(otherTeacherExamId))
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.ok(!teacher.events.some(changedFor(otherTeacherExamId)), 'another teacher\'s exam is never sent')
  assert.ok(!other.events.some(changedFor(examId)))
})

it('sends the first change at once and a burst as one follow-up with the latest reason', async (test) => {
  const api = await startApi(test)
  const teacher = await openStream(api.url, teacherId)
  test.after(() => teacher.close())
  await teacher.next((event) => event.event === 'ready')

  const sentAt = Date.now()
  for (let index = 0; index < 5; index++) {
    api.events.emit(ATTEMPT_SUBMITTED, { examId, attemptId: `a${index}`, studentId, submittedAt: new Date(), reason: 'student', answers: [] })
  }
  api.events.emit(SCORES_CHANGED, { examId })
  const first = JSON.parse((await teacher.next(changedFor(examId))).data) as AnalyticsLiveEvent
  assert.equal(first.reason, 'attempt_submitted')
  assert.ok(Date.now() - sentAt < LIVE_COALESCE_MS, 'the first change is not delayed')
  await new Promise((resolve) => setTimeout(resolve, LIVE_COALESCE_MS * 2 + 100))
  const sent = teacher.events.filter(changedFor(examId)).map((event) => (JSON.parse(event.data) as AnalyticsLiveEvent).reason)
  assert.deepEqual(sent, ['attempt_submitted', 'scores_changed'], 'six changes give two messages')
  assert.ok(!JSON.stringify(teacher.events).includes('score":'), 'no scores on the stream')
})

it('is for teachers and admins: 401 signed out, 403 for students', async (test) => {
  const api = await startApi(test)
  await assertError(await api.request('/analytics/live', null), 401, 'UNAUTHENTICATED')
  await assertError(await api.request('/analytics/live', studentId), 403, 'FORBIDDEN')
})

it('ends a stream at the next message once its session is over (signed out, revoked or expired)', async (test) => {
  const api = await startApi(test)
  const teacher = await openStream(api.url, teacherId)
  test.after(() => teacher.close())
  await teacher.next((event) => event.event === 'ready')

  api.live.changed(examId, 'scores_changed')
  await teacher.next(changedFor(examId))
  api.state.signedOut.add(teacherId)
  await new Promise((resolve) => setTimeout(resolve, LIVE_COALESCE_MS + 50))
  api.live.changed(examId, 'attempt_submitted')

  await teacher.ended
  const sent = teacher.events.filter(changedFor(examId)).map((event) => (JSON.parse(event.data) as AnalyticsLiveEvent).reason)
  assert.deepEqual(sent, ['scores_changed'], 'nothing is sent after the session ended')
})
