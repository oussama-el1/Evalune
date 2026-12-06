import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthSession, PageMeta, TeacherExamIntegrityResponse, TeacherIntegrityIndexResponse, TeacherIntegrityReport } from '@evalune/contracts'
import { renderRoute } from '@/test/renderRoute'

vi.mock('@/lib/realtime', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/realtime')>(),
  connectRealtime: () => ({ on: vi.fn(), removeAllListeners: vi.fn(), disconnect: vi.fn() }),
}))

const teacherId = '113b47ad-499f-4fa3-b6d1-3727d51051ab'
const organizationId = '641a9530-e19b-4370-91fa-44a71de62398'
const examId = '4f22d714-e9ff-4c74-b9db-91b16454f6de'
const attemptId = '1366ac87-095c-445f-80dd-658ec948a7fc'
const caseOnlyAttemptId = 'a55b6a2d-358c-497b-8948-f5dd184d5081'
const integrityPath = '/teacher/exams/integrity'
const examPath = `/teacher/exams/${examId}/integrity`
const moment = '2026-11-01T10:00:00.000Z'
const student = { id: 'a05d74a0-0154-4485-81fa-b235d6db8cde', name: 'Grace Lin' }
const caseOnlyStudent = { id: '74eb7cc9-7f4d-4507-aae8-4e9fa59732e4', name: 'Luis Bernal' }
const session: AuthSession = {
  user: {
    id: teacherId, name: 'Sam Rivera', email: 'teacher@example.com', avatarUrl: null,
    role: 'teacher', onboarded: true, emailVerified: true, createdAt: moment,
  },
  organizations: [{ id: organizationId, name: 'Example School', role: 'owner' }],
  expiresAt: '2030-01-01T00:00:00.000Z',
}
const pageMeta = (total: number, page = 1): PageMeta => ({ page, pageSize: 25, total, pageCount: Math.max(1, Math.ceil(total / 25)) })
const exam = {
  id: examId, title: 'Cell Biology Midterm', organizationId, type: 'remote', status: 'in_review',
  code: null, windowStartsAt: null, windowEndsAt: null,
} satisfies TeacherIntegrityReport['exam']
const decision = { decision: 'penalty', comment: 'Reviewed the timeline.', penaltyPoints: 2 } as const
const exams = {
  items: [{ id: examId, title: exam.title, status: exam.status, type: exam.type, alertCount: 2, affectedAttemptCount: 2 }],
  meta: pageMeta(1),
} satisfies TeacherIntegrityIndexResponse
const attempts = {
  exam,
  items: [
    { attemptId, student, status: 'submitted', alertCount: 2, highestSeverity: 'high', decision },
    { attemptId: caseOnlyAttemptId, student: caseOnlyStudent, status: 'submitted', alertCount: 0, highestSeverity: null, decision: null },
  ],
  meta: pageMeta(2),
} satisfies TeacherExamIntegrityResponse
const report = {
  exam, student, status: 'submitted', decision, canRecordDecision: false, decisionUnavailableReason: 'decision_already_recorded',
  score: { total: 80, max: 100 },
  policy: { examId, securityLevel: 'strict', violationRule: 'lock_after', violationThreshold: 3 },
  violationCount: 2,
  timeline: [{ id: 'event-1', occurredAt: moment, type: 'TAB_HIDDEN', severity: 'high', durationMs: null, detail: 'The exam tab became hidden.' }],
  cases: [],
} satisfies TeacherIntegrityReport

function mockApi(handle: (url: URL, init: RequestInit) => Response | Promise<Response>) {
  const fetch = vi.fn((input: string, init: RequestInit = {}) => {
    const url = new URL(input, 'https://evalune.test')
    if (url.pathname === '/api/v1/auth/session') return Response.json(session)
    if (url.pathname === `/api/v1/exams/${examId}`) return Response.json(exam)
    if (url.pathname === `/api/v1/organizations/${organizationId}/exams`) return Response.json({ items: [], meta: pageMeta(0) })
    return handle(url, init)
  })
  vi.stubGlobal('fetch', fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

describe('Teacher integrity review navigation', () => {
  it.each(['/teacher/exams', '/teacher/integrity'])('opens the integrity overview from %s', async (path) => {
    mockApi((url) => {
      if (url.pathname === '/api/v1/teacher/integrity') return Response.json(exams)
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    const { router } = renderRoute(path)

    if (path === '/teacher/exams') {
      const link = await screen.findByRole('link', { name: /^Integrity$/ })
      expect(link).toHaveAttribute('href', integrityPath)
      fireEvent.click(link)
    }

    expect(await screen.findByRole('link', { name: `Review alerts for ${exam.title}` })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(integrityPath)
  })

  it('opens a report from Exams and links back through the affected attempt and exam lists', async () => {
    mockApi((url) => {
      if (url.pathname === '/api/v1/teacher/integrity') return Response.json(exams)
      if (url.pathname === `/api/v1/exams/${examId}/integrity`) return Response.json(attempts)
      if (url.pathname === `/api/v1/attempts/${attemptId}/integrity-report`) return Response.json(report)
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    const { router } = renderRoute('/teacher/exams')

    fireEvent.click(await screen.findByRole('link', { name: 'Integrity review' }))
    expect(await screen.findByText('Remote · 2 alerts · 2 affected attempts')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(integrityPath)
    fireEvent.click(screen.getByRole('link', { name: `Review alerts for ${exam.title}` }))

    expect(await screen.findByRole('heading', { name: exam.title })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(examPath)
    const alertRow = within(screen.getByRole('row', { name: /Grace Lin/ }))
    expect(alertRow.getByText('High')).toBeInTheDocument()
    expect(alertRow.getByText('Penalty')).toBeInTheDocument()
    const caseRow = within(screen.getByRole('row', { name: /Luis Bernal/ }))
    expect(caseRow.getByText('0')).toBeInTheDocument()
    expect(caseRow.getByText('No alert severity')).toBeInTheDocument()
    expect(caseRow.getByText('No decision')).toBeInTheDocument()
    fireEvent.click(alertRow.getByRole('link', { name: `Open report for ${student.name}` }))

    expect(await screen.findByRole('heading', { name: `Integrity report · ${student.name}` })).toBeInTheDocument()
    expect(screen.getByText('The exam tab became hidden.')).toBeInTheDocument()
    expect(screen.getByText(decision.comment)).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(`${examPath}/${attemptId}`)
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: exam.title }))

    expect(await screen.findByRole('row', { name: /Grace Lin/ })).toBeInTheDocument()
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Integrity review' }))
    expect(await screen.findByRole('link', { name: `Review alerts for ${exam.title}` })).toBeInTheDocument()
  })

  it.each([
    { path: integrityPath, apiPath: '/api/v1/teacher/integrity', loading: 'Loading integrity exams…', error: 'Could not load integrity exams',
      empty: 'No exams with integrity activity', response: { items: [], meta: pageMeta(0) } },
    { path: examPath, apiPath: `/api/v1/exams/${examId}/integrity`, loading: 'Loading affected attempts…', error: 'Could not load affected attempts',
      empty: 'No affected attempts', response: { exam, items: [], meta: pageMeta(0) } },
    { path: `${examPath}/${attemptId}`, apiPath: `/api/v1/attempts/${attemptId}/integrity-report`, loading: 'Loading integrity report…',
      error: 'Could not load integrity report', empty: 'No evidence recorded', response: { ...report, timeline: [] } },
  ])('shows loading, failure and retry states at $path', async ({ path, apiPath, loading, error, empty, response }) => {
    let completeFirstRequest!: (response: Response) => void
    const firstRequest = new Promise<Response>((resolve) => { completeFirstRequest = resolve })
    let requestCount = 0
    mockApi((url) => {
      if (url.pathname !== apiPath) throw new Error(`Unexpected API request: ${url.pathname}`)
      requestCount += 1
      return requestCount === 1 ? firstRequest : Response.json(response)
    })
    renderRoute(path)

    expect(await screen.findByText(loading)).toBeInTheDocument()
    completeFirstRequest(Response.json({ code: 'INTERNAL_ERROR', message: 'Try again shortly.' }, { status: 500 }))
    expect(await screen.findByRole('alert')).toHaveTextContent(error)
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText(empty)).toBeInTheDocument()
    expect(requestCount).toBe(2)
  })

  it('fetches the selected page from the API', async () => {
    const fetch = mockApi((url) => {
      const page = Number(url.searchParams.get('page'))
      return Response.json({ ...exams, meta: pageMeta(26, page) })
    })
    const { router } = renderRoute(integrityPath)

    fireEvent.click(await screen.findByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(router.state.location.search).toBe('?page=2')
    expect(fetch).toHaveBeenCalledWith('/api/v1/teacher/integrity?page=2&pageSize=25', expect.anything())
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })
})

describe('Recording an integrity decision from the report', () => {
  const originalDialog = Object.getOwnPropertyDescriptors(HTMLDialogElement.prototype)
  const reportPath = `/api/v1/attempts/${attemptId}/integrity-report`
  const decisionPath = `/api/v1/attempts/${attemptId}/integrity-decision`
  const reviewable: TeacherIntegrityReport = {
    ...report, decision: null, canRecordDecision: true, decisionUnavailableReason: null,
  }

  beforeEach(() => {
    // jsdom has no native dialog interaction. Reflect visibility for role queries.
    Object.defineProperties(HTMLDialogElement.prototype, {
      showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true } },
      close: { configurable: true, value(this: HTMLDialogElement) { this.open = false } },
    })
  })

  afterEach(() => {
    for (const name of ['showModal', 'close'] as const) {
      if (originalDialog[name]) Object.defineProperty(HTMLDialogElement.prototype, name, originalDialog[name])
      else Reflect.deleteProperty(HTMLDialogElement.prototype, name)
    }
  })

  function confirmDecision() {
    fireEvent.click(screen.getByRole('button', { name: 'Record decision' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Record' }))
  }

  it('pages through the evidence timeline and returns to the first page when the refreshed timeline shrinks', async () => {
    const entry = report.timeline[0]!
    let timeline = Array.from({ length: 11 }, (_, index) => ({
      ...entry, id: `event-${index + 1}`, detail: `Evidence ${index + 1}`,
      countsAsViolation: index === 0 ? true : index === 1 ? false : undefined,
    }))
    mockApi((url) => {
      if (url.pathname === reportPath) return Response.json({ ...reviewable, timeline })
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    renderRoute(`${examPath}/${attemptId}`)

    const pages = within(await screen.findByRole('navigation', { name: 'Integrity timeline pages' }))
    expect(pages.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(pages.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('columnheader', { name: 'Counts as violation' })).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Evidence 1$/ })).getByRole('cell', { name: 'Violation' })).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Evidence 2$/ })).getByRole('cell', { name: 'Not counted' })).toBeInTheDocument()
    expect(screen.getByText('Evidence 10')).toBeInTheDocument()
    expect(screen.queryByText('Evidence 11')).not.toBeInTheDocument()
    fireEvent.click(pages.getByRole('button', { name: 'Next page' }))
    expect(pages.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(pages.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(screen.getByText('Evidence 11')).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Evidence 11$/ })).getByRole('cell', { name: 'Not counted' })).toBeInTheDocument()
    expect(screen.queryByText('Evidence 10')).not.toBeInTheDocument()
    fireEvent.click(pages.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByText('Evidence 10')).toBeInTheDocument()
    fireEvent.click(pages.getByRole('button', { name: 'Next page' }))

    timeline = timeline.slice(0, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Refresh report' }))
    expect(await screen.findByText('Evidence 1')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Integrity timeline pages' })).not.toBeInTheDocument()
  })

  it('confirms an existing case escalation and displays the saved state', async () => {
    const entry = { id: caseOnlyAttemptId, source: 'manual', status: 'open', escalatedToAdminAt: null } as const
    const escalationPath = `/api/v1/attempts/${attemptId}/integrity-cases/${entry.id}/escalate`
    const escalate = vi.fn(() => Response.json({ ...entry, escalatedToAdminAt: moment }))
    mockApi((url, init) => {
      if (url.pathname === reportPath) return Response.json({ ...reviewable, cases: [entry] })
      if (url.pathname === escalationPath && init.method === 'POST') return escalate()
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    renderRoute(`${examPath}/${attemptId}`)

    fireEvent.click(await screen.findByRole('button', { name: 'Escalate to admin' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Escalate' }))
    expect(await screen.findByText(/Escalated to admin/)).toBeInTheDocument()
    expect(escalate).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Escalate to admin' })).not.toBeInTheDocument()
  })

  it('sends an explicitly entered penalty and shows the saved response and refreshed report', async () => {
    let stored: TeacherIntegrityReport = reviewable
    const post = vi.fn((body: unknown) => {
      expect(body).toEqual({ decision: 'penalty', penaltyPoints: 2.5, comment: 'Checked the evidence.' })
      const saved = { decision: 'penalty', penaltyPoints: 2.5, comment: 'Checked the evidence.' } as const
      stored = { ...report, decision: saved }
      return Response.json(saved)
    })
    mockApi((url, init) => {
      if (url.pathname === reportPath) return Response.json(stored)
      if (url.pathname === decisionPath && init.method === 'POST') return post(JSON.parse(String(init.body)))
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    renderRoute(`${examPath}/${attemptId}`)

    fireEvent.click(await screen.findByRole('radio', { name: /Apply a penalty/ }))
    const points = screen.getByRole('spinbutton', { name: 'Points' })
    expect(points).toHaveValue(null)
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason for the record' }), { target: { value: '  Checked the evidence.  ' } })
    expect(screen.getByRole('button', { name: 'Record decision' })).toBeDisabled()
    fireEvent.change(points, { target: { value: '2.5' } })
    confirmDecision()

    expect(await screen.findByText(/2.5 points deducted/)).toBeInTheDocument()
    expect(post).toHaveBeenCalledTimes(1)
    stored = { ...stored, score: { total: 84, max: 100 } }
    fireEvent.click(screen.getByRole('button', { name: 'Refresh report' }))
    expect(await screen.findByText('84/100')).toBeInTheDocument()
    expect(screen.getByText('Checked the evidence.')).toBeInTheDocument()
  })

  it('reloads the saved decision when another tab wins a decision conflict', async () => {
    let stored = reviewable
    mockApi((url, init) => {
      if (url.pathname === reportPath) return Response.json(stored)
      if (url.pathname === decisionPath && init.method === 'POST') {
        stored = report
        return Response.json({ code: 'CONFLICT', message: 'A decision has already been recorded.' }, { status: 409 })
      }
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    renderRoute(`${examPath}/${attemptId}`)

    await screen.findByRole('button', { name: 'Record decision' })
    confirmDecision()

    expect(await screen.findByText(decision.comment)).toBeInTheDocument()
    expect(screen.getByText('A decision has already been recorded.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Record decision' })).not.toBeInTheDocument()
  })

  it('keeps evidence visible when the attempt is read-only and enables review after a refresh', async () => {
    let stored: TeacherIntegrityReport = {
      ...reviewable, status: 'in_progress', exam: { ...exam, status: 'open' },
      canRecordDecision: false, decisionUnavailableReason: 'exam_not_in_review',
    }
    mockApi((url) => {
      if (url.pathname === reportPath) return Response.json(stored)
      throw new Error(`Unexpected API request: ${url.pathname}`)
    })
    renderRoute(`${examPath}/${attemptId}`)

    expect(await screen.findByText('Decisions are available when the exam is closed or in review.')).toBeInTheDocument()
    expect(screen.getByText('The exam tab became hidden.')).toBeInTheDocument()
    const sections = within(screen.getByRole('navigation', { name: 'Exam sections' }))
    expect(sections.getByRole('link', { name: 'Grading' })).toHaveAttribute('href', `/teacher/exams/${examId}/grading`)
    expect(screen.queryByRole('button', { name: 'Record decision' })).not.toBeInTheDocument()
    stored = reviewable
    fireEvent.click(screen.getByRole('button', { name: 'Refresh report' }))
    expect(await screen.findByRole('button', { name: 'Record decision' })).toBeEnabled()
  })
})
