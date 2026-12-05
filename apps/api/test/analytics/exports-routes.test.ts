import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { it } from 'node:test'
import type { ExportJobResponse } from '@evalune/contracts'
import { ExportStorageUnavailableError } from '../../src/modules/analytics/export-file-store'
import { EXPORT_QUEUE, EXPORT_TTL_MS } from '../../src/modules/analytics/exports.service'
import { adminId, assertError, draftExamId, examId, otherTeacherId, startApi, studentId, teacherId } from './analytics-test-app'

async function created(response: Response): Promise<ExportJobResponse> {
  const body = await response.json()
  assert.equal(response.status, 202, JSON.stringify(body))
  return body
}

it('queues an export job with its filters and writes the audit log', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'csv', filters: { attempts: 'exclude_flagged', group: '  ' } }))

  assert.equal(job.status, 'queued')
  assert.equal(job.format, 'csv')
  assert.deepEqual(job.filters, { attempts: 'exclude_flagged' }, 'empty filters are dropped')
  assert.equal(job.downloadUrl, null)
  assert.deepEqual(api.state.enqueued, [{ name: EXPORT_QUEUE, id: job.id }])
  assert.equal(api.state.jobs[0]!.requestedById, teacherId)
  assert.equal(api.state.audits.length, 1)
  assert.equal(api.state.audits[0]!.action, 'analytics.export_requested')
  assert.deepEqual(api.state.audits[0]!.details, { exportId: job.id, format: 'csv', filters: { attempts: 'exclude_flagged' } })
})

it('returns the same waiting job for a double click', async (test) => {
  const api = await startApi(test)
  const first = await created(await api.createExport({ format: 'pdf' }))
  const second = await created(await api.createExport({ format: 'pdf', filters: { attempts: 'all' } }, teacherId, examId, { 'Idempotency-Key': 'abc' }))
  assert.equal(second.id, first.id)
  assert.equal(api.state.jobs.length, 1)
  assert.equal(api.state.audits.length, 1)
  const other = await created(await api.createExport({ format: 'csv' }))
  assert.notEqual(other.id, first.id, 'another format is another export')
})

it('builds the CSV grade sheet and hands out the download link once ready', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'csv' }))
  await api.exports.run(job.id)

  const [saved] = api.state.saved
  assert.ok(saved)
  assert.equal(saved.inTransaction, true)
  assert.deepEqual([saved.ownerId, saved.purpose, saved.name, saved.mimeType], [teacherId, 'export', 'results-genetics-quiz-2.csv', 'text/csv; charset=utf-8'])
  const text = saved.data.toString('utf8')
  assert.ok(text.startsWith('﻿'), 'UTF-8 BOM')
  const lines = text.slice(1).trimEnd().split('\r\n')
  assert.equal(lines.length, 6, 'header + the 5 counted students (cancelled one left out by default)')
  assert.ok(lines[0]!.startsWith('Student,Email,Status,Submitted at (UTC),Time spent (min),Q1 (1 pts),Q2 (2 pts),Q3 (4 pts),'))
  assert.ok(text.includes('Élodie Benali,student0@example.com,Submitted,'), 'accents kept')
  assert.ok(text.includes(`"'=HYPERLINK(""http://evil"")"`), 'formula neutralised')

  const response = await api.getExport(job.id)
  assert.equal(response.status, 200)
  const ready: ExportJobResponse = await response.json()
  assert.equal(ready.status, 'ready')
  assert.match(ready.downloadUrl!, /^\/api\/v1\/files\/[0-9a-f-]+\/content\?exp=/)
  assert.equal(ready.fileName, 'results-genetics-quiz-2.csv')
  assert.equal(ready.sizeBytes, saved.data.length)
  assert.equal(ready.expired, false)
  const expiresIn = Date.parse(ready.expiresAt!) - Date.now()
  assert.ok(expiresIn > EXPORT_TTL_MS - 60_000 && expiresIn <= EXPORT_TTL_MS, 'deleted 24 h after it is ready')
})

it('builds a PDF class report', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'pdf', filters: { attempts: 'include_cancelled' } }))
  await api.exports.run(job.id)
  const [saved] = api.state.saved
  assert.equal(saved!.mimeType, 'application/pdf')
  assert.equal(saved!.name, 'statistics-genetics-quiz-2.pdf')
  assert.equal(saved!.data.subarray(0, 5).toString('latin1'), '%PDF-')
  assert.ok(saved!.data.length > 1000)
})

it('ends failed with a clear message while Member 1\'s createGenerated is missing', async (test) => {
  const api = await startApi(test, { pendingStore: true })
  const job = await created(await api.createExport({ format: 'csv' }))

  const error = await api.exports.run(job.id).then(() => null, (thrown: unknown) => thrown)
  assert.ok(error instanceof ExportStorageUnavailableError)
  assert.equal((error as ExportStorageUnavailableError).retryable, false, 'the queue gives up at once')
  assert.equal(api.state.jobs[0]!.status, 'processing', 'the transaction rolled back; nothing saved')
  await api.exports.markFailed(job.id, error)

  const failed: ExportJobResponse = await (await api.getExport(job.id)).json()
  assert.equal(failed.status, 'failed')
  assert.equal(failed.errorMessage, "Saving export files isn't available yet (waiting for the files module). Your data is unchanged.")
  assert.equal(failed.downloadUrl, null)
})

it('hides internal errors behind a generic failure message', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'csv' }))
  await api.exports.markFailed(job.id, new Error('connection reset by 10.0.0.3'))
  const failed: ExportJobResponse = await (await api.getExport(job.id)).json()
  assert.equal(failed.status, 'failed')
  assert.equal(failed.errorMessage, 'The export could not be prepared. Your data is unchanged; try again.')
  await api.exports.run(job.id)
  assert.equal(api.state.saved.length, 0, 'a failed job is not run again')
})

it('expires the link after 24 hours and the cleanup deletes the file', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'csv' }))
  await api.exports.run(job.id)
  const row = api.state.jobs[0]!
  const fileId = row.fileId!

  assert.equal(await api.cleanup.deleteExpired(), 0, 'nothing expired yet')
  row.expiresAt = new Date(Date.now() - 1000)
  const expired: ExportJobResponse = await (await api.getExport(job.id)).json()
  assert.deepEqual([expired.status, expired.expired, expired.downloadUrl], ['ready', true, null])

  assert.equal(await api.cleanup.deleteExpired(), 1)
  assert.deepEqual(api.state.deletedFiles, [{ userId: teacherId, fileId }], 'deleted as its owner, the requester')
  assert.equal(row.fileId, null, 'the job stays, unlinked')
  assert.equal(await api.cleanup.deleteExpired(), 0, 'not tried twice')
})

it('refuses other formats and bad bodies with 422', async (test) => {
  const api = await startApi(test)
  for (const format of ['json', 'xml', 'docx', undefined]) {
    const body = await assertError(await api.createExport({ format }), 422, 'VALIDATION_FAILED')
    assert.ok(body.fieldErrors?.format, JSON.stringify(body))
  }
  const json = await assertError(await api.createExport({ format: 'json' }), 422, 'VALIDATION_FAILED')
  assert.match(json.fieldErrors.format[0], /JSON and XML exports are not available yet/)
  const dates = await assertError(await api.createExport({ format: 'csv', filters: { from: '2026-10-20', to: '2026-10-01' } }), 422, 'VALIDATION_FAILED')
  assert.ok(dates.fieldErrors?.['filters.to'], JSON.stringify(dates))
  await assertError(await api.createExport({ format: 'csv', filters: { attempts: 'everyone' } }), 422, 'VALIDATION_FAILED')
  await assertError(await api.createExport({ format: 'csv', filters: 'all' }), 422, 'VALIDATION_FAILED')
  await assertError(await api.createExport({ format: 'csv', extra: true }), 422, 'VALIDATION_FAILED')
  await assertError(await api.createExport({ format: 'csv' }, teacherId, examId, { 'Idempotency-Key': 'x'.repeat(129) }), 422, 'VALIDATION_FAILED')
  await assertError(await api.createExport({ format: 'csv' }, teacherId, 'nope'), 422, 'VALIDATION_FAILED')
  await assertError(await api.getExport('nope'), 422, 'VALIDATION_FAILED')
  assert.equal(api.state.jobs.length, 0)
})

it('is for the exam owner only: 401, 403, 404, and 409 before the exam is closed', async (test) => {
  const api = await startApi(test)
  await assertError(await api.createExport({ format: 'csv' }, null), 401, 'UNAUTHENTICATED')
  await assertError(await api.createExport({ format: 'csv' }, studentId), 403, 'FORBIDDEN')
  await assertError(await api.createExport({ format: 'csv' }, adminId), 403, 'FORBIDDEN')
  await assertError(await api.createExport({ format: 'csv' }, otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.createExport({ format: 'csv' }, teacherId, draftExamId), 409, 'CONFLICT')

  const job = await created(await api.createExport({ format: 'csv' }))
  await assertError(await api.getExport(job.id, null), 401, 'UNAUTHENTICATED')
  await assertError(await api.getExport(job.id, studentId), 403, 'FORBIDDEN')
  await assertError(await api.getExport(job.id, adminId), 403, 'FORBIDDEN')
  await assertError(await api.getExport(job.id, otherTeacherId), 404, 'NOT_FOUND')
  await assertError(await api.getExport(randomUUID()), 404, 'NOT_FOUND')
})

it('refuses an export in a suspended organization (409)', async (test) => {
  const api = await startApi(test, { suspended: true })
  await assertError(await api.createExport({ format: 'csv' }), 409, 'ORGANIZATION_SUSPENDED')
  assert.equal((await api.examAnalytics()).status, 200, 'reading statistics still works')
})

it('queues a job again when Redis lost it', async (test) => {
  const api = await startApi(test)
  const job = await created(await api.createExport({ format: 'csv' }))
  api.state.enqueued.length = 0 // Redis restarted
  await api.getExport(job.id)
  assert.deepEqual(api.state.enqueued, [{ name: EXPORT_QUEUE, id: job.id }])
})
