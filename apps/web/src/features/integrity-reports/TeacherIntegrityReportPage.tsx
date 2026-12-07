import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import type {
  IntegrityDecisionType, IntegrityDecisionUnavailableReason, RecordedIntegrityDecision, RecordIntegrityDecisionRequest, TeacherIntegrityCase,
  TeacherIntegrityRelatedAttempt, TeacherIntegrityReport,
} from '@evalune/contracts'
import { Button, Chip, ConfirmDialog, EmptyState, Field, Input, Notice, Panel, Radio, Spinner, Textarea } from '@evalune/ui'
import { AttemptStatusChip } from '@/components/exam/AttemptStatusChip'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { LinkButton } from '@/components/LinkButton'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { useToast } from '@/components/toast/ToastProvider'
import { api, ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import {
  attemptIntegrityReportPath, formatIntegrityLabel as label, IntegrityBreadcrumb, IntegrityEventChip, IntegrityPagination, IntegritySeverityChip,
} from './integrity-review-ui'

const time = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' })
const TIMELINE_PAGE_SIZE = 10
const RELATED_PAGE_SIZE = 5
const choices = [
  ['accept', 'Accept attempt', 'No penalty. Events stay in the record.'],
  ['penalty', 'Apply a penalty', 'Deduct points from the final score.'],
  ['cancel', 'Cancel attempt', 'The attempt receives no score.'],
] as const

const unavailableMessages: Record<IntegrityDecisionUnavailableReason, string> = {
  exam_not_in_review: 'Decisions are available when the exam is closed or in review.',
  attempt_not_submitted: 'This attempt must be submitted before you can record a decision.',
  organization_suspended: 'The organization is suspended. You can still review the saved evidence.',
  results_published: 'The exam results have been published. The decision can no longer change.',
  decision_already_recorded: 'A decision has already been recorded.',
}

export function TeacherIntegrityReportPage() {
  const { examId, attemptId } = useParams()
  const { state: session } = useSession()
  const teacherId = session.status === 'signed-in' ? session.session.user.id : undefined
  if (!examId || !attemptId) return <Notice tone="error" title="Integrity report unavailable" />
  return <Report key={`${teacherId}/${examId}/${attemptId}`} examId={examId} attemptId={attemptId} />
}

function Report({ examId, attemptId }: { examId: string; attemptId: string }) {
  const [report, setReport] = useState<TeacherIntegrityReport>()
  const [timelinePage, setTimelinePage] = useState(1)
  const [relatedPage, setRelatedPage] = useState(1)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState('')
  const [request, setRequest] = useState(0)
  const [completedRequest, setCompletedRequest] = useState(-1)
  const refreshing = request !== completedRequest

  function refresh() {
    setError('')
    setRequest((current) => current + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        const data = await api<TeacherIntegrityReport>(`/attempts/${encodeURIComponent(attemptId)}/integrity-report`, { signal: controller.signal })
        if (controller.signal.aborted) return
        if (data.exam.id !== examId) {
          setReport(undefined)
          setError('This attempt belongs to another exam.')
          return
        }
        const relatedAttempts = data.relatedAttempts ?? []
        setReport({ ...data, relatedAttempts })
        setTimelinePage((page) => Math.min(page, Math.max(1, Math.ceil(data.timeline.length / TIMELINE_PAGE_SIZE))))
        setRelatedPage((page) => Math.min(page, Math.max(1, Math.ceil(relatedAttempts.length / RELATED_PAGE_SIZE))))
      } catch (err) {
        if (controller.signal.aborted) return
        setReport(undefined)
        setError(err instanceof ApiError ? err.message : 'Try loading the report again.')
      } finally {
        if (!controller.signal.aborted) setCompletedRequest(request)
      }
    }
    void read()
    return () => controller.abort()
  }, [attemptId, examId, request])

  if (error) return <Notice tone="error" title="Could not load integrity report" action={
    <Button size="sm" onClick={refresh}>Retry</Button>
  }>{error}</Notice>
  if (!report) return <div role="status" className="flex items-center gap-2 p-5 text-muted"><Spinner /> Loading integrity report…</div>

  const { student, timeline, decision, status, policy, score, violationCount } = report
  const timelinePageCount = Math.ceil(timeline.length / TIMELINE_PAGE_SIZE)
  const firstTimelineEntry = (timelinePage - 1) * TIMELINE_PAGE_SIZE
  const visibleTimeline = timeline.slice(firstTimelineEntry, firstTimelineEntry + TIMELINE_PAGE_SIZE)
  const policyText = policy.violationRule === 'warn_only'
    ? 'Warn only'
    : `${policy.violationRule === 'lock_after' ? 'Lock' : 'Auto-submit'} after ${policy.violationThreshold}`

  return (
    <>
      <title>{student.name} · Integrity report · Evalune</title>
      <ExamHeader exam={report.exam} active="grading" breadcrumb={<IntegrityBreadcrumb exam={report.exam} student={student.name} />} />
      <ReportLayout>
        <Panel title={`Integrity report · ${student.name}`} className="2xl:flex 2xl:max-h-full 2xl:min-h-0 2xl:flex-col"
          bodyClassName="2xl:flex 2xl:min-h-0 2xl:flex-1 2xl:flex-col"
          actions={<Button icon="refresh" size="sm" loading={refreshing} onClick={() => { setConflict(''); refresh() }}>Refresh report</Button>}
          sub={`${timeline.length} timeline ${timeline.length === 1 ? 'entry' : 'entries'} · ${violationCount} counted ${violationCount === 1 ? 'violation' : 'violations'}`} padded={false}>
          {timeline.length === 0 ? <EmptyState title="No evidence recorded" body="Saved events and checks for this attempt will appear here." /> : (
            <div role="region" aria-label="Integrity evidence timeline" tabIndex={0} className="relative overflow-x-auto 2xl:min-h-0 2xl:flex-1 2xl:overflow-y-auto">
              <table className="w-full text-left text-[14px]">
                <thead className="sticky top-0 z-10 bg-surface text-muted">
                  <tr>{['Time', 'Event', 'Severity', 'Counts as violation', 'Duration', 'Detail'].map((column) => (
                    <th key={column} scope="col" className="px-4 py-3 font-medium">{column}</th>
                  ))}</tr>
                </thead>
                <tbody>{visibleTimeline.map((entry) => (
                  <tr key={entry.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3 font-mono">
                      <time dateTime={entry.occurredAt} title={new Date(entry.occurredAt).toLocaleString()}>
                        {time.format(new Date(entry.occurredAt))}
                      </time>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3"><IntegrityEventChip type={entry.type} /></td>
                    <td className="px-4 py-3">{entry.severity ? (
                      <IntegritySeverityChip severity={entry.severity} />
                    ) : <Chip tone="neutral">No severity</Chip>}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {entry.countsAsViolation === true
                        ? <Chip tone="warning">Violation</Chip>
                        : <Chip tone="neutral">Not counted</Chip>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono">{entry.durationMs === null ? '—' : `${entry.durationMs / 1000} s`}</td>
                    <td className="min-w-[16rem] px-4 py-3 text-ink-2">{entry.detail}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <IntegrityPagination label="Integrity timeline pages"
            meta={{ page: timelinePage, pageCount: timelinePageCount }} onPage={setTimelinePage} />
        </Panel>
        <aside className="relative space-y-6 2xl:-mr-4 2xl:max-h-full 2xl:min-h-0 2xl:overflow-y-auto 2xl:pr-4">
          <Panel title="Context">
            <dl className="space-y-2 text-[14px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt>
                <dd><AttemptStatusChip status={status} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Score before decision</dt>
                <dd className="font-mono">{score ? `${score.total}/${score.max}` : 'Unavailable until graded'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Policy</dt><dd>{label(policy.securityLevel)} · {policyText}</dd></div>
            </dl>
          </Panel>
          {report.cases.length > 0 && <Panel title="Integrity cases">
            <ul className="space-y-4">
              {report.cases.map((entry) => <li key={entry.id}>
                <CaseEscalation entry={entry} attemptId={attemptId} onSaved={(saved) => {
                  setReport((current) => current && {
                    ...current, cases: current.cases.map((item) => item.id === saved.id ? saved : item),
                  })
                }} />
              </li>)}
            </ul>
          </Panel>}
          <Panel title="Decision">
            {conflict && <div className="mb-3"><Notice tone="warning" title="Decision could not be recorded">{conflict}</Notice></div>}
            {decision ? <RecordedDecision value={decision} published={report.exam.status === 'results_published'} />
              : report.canRecordDecision ? (
                <DecisionForm attemptId={attemptId} student={student.name} disabled={refreshing}
                  openCaseCount={report.cases.filter((entry) => entry.status === 'open').length}
                  onSaved={(saved) => {
                    setConflict('')
                    setReport((current) => current && {
                      ...current, decision: saved, canRecordDecision: false, decisionUnavailableReason: 'decision_already_recorded',
                    })
                  }}
                  onConflict={(message) => { setConflict(message); refresh() }} />
              ) : <Notice tone="info" title="Decision unavailable">
                {report.decisionUnavailableReason ? unavailableMessages[report.decisionUnavailableReason]
                  : 'Decisions require a submitted attempt in a closed exam or an exam in review, and an active organization.'}
              </Notice>}
          </Panel>
          <RelatedStudents examId={examId} attempts={report.relatedAttempts} page={relatedPage} onPage={setRelatedPage} />
        </aside>
      </ReportLayout>
    </>
  )
}

/** Two columns from 2xl: the page fits the window, and the timeline and the side column scroll on their own. */
function ReportLayout({ children }: { children: ReactNode }) {
  const grid = useFitToWindow<HTMLDivElement>({ minHeight: 420, minWidth: 1536 })
  return <div ref={grid} className="grid items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-rows-[minmax(0,1fr)]">{children}</div>
}

/** Students who share an escalated similarity pair with this one. Each needs their own decision. */
function RelatedStudents({ examId, attempts, page, onPage }: {
  examId: string
  attempts: TeacherIntegrityRelatedAttempt[]
  page: number
  onPage: (page: number) => void
}) {
  if (attempts.length === 0) return null
  const pageCount = Math.ceil(attempts.length / RELATED_PAGE_SIZE)
  const first = (page - 1) * RELATED_PAGE_SIZE
  const visible = attempts.slice(first, first + RELATED_PAGE_SIZE)

  return (
    <Panel title="Related students" sub="Shared escalated similar answers. Each student needs their own decision." padded={false}>
      <ul aria-label="Related students">
        {visible.map((related) => (
          <li key={related.attemptId} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 first:border-t-0">
            <div className="min-w-0">
              <p className="break-words text-[14px]">{related.studentName}</p>
              {related.hasDecision
                ? <Chip tone="success">Decision recorded</Chip>
                : <Chip tone="warning">Awaiting decision</Chip>}
            </div>
            <LinkButton to={attemptIntegrityReportPath(examId, related.attemptId)} size="sm"
              variant={related.hasDecision ? 'secondary' : 'primary'}
              aria-label={`${related.hasDecision ? 'View decision for' : 'Review'} ${related.studentName}`}>
              {related.hasDecision ? 'View decision' : 'Review'}
            </LinkButton>
          </li>
        ))}
      </ul>
      <IntegrityPagination label="Related students pages" meta={{ page, pageCount }} onPage={onPage} />
    </Panel>
  )
}

function CaseEscalation({ entry, attemptId, onSaved }: {
  entry: TeacherIntegrityCase
  attemptId: string
  onSaved: (entry: TeacherIntegrityCase) => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function escalate() {
    setConfirm(false)
    setBusy(true)
    setError('')
    try {
      const path = `/attempts/${encodeURIComponent(attemptId)}/integrity-cases/${encodeURIComponent(entry.id)}/escalate`
      onSaved(await api<TeacherIntegrityCase>(path, { method: 'POST' }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Try escalating the case again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-2">
      <p>{entry.source === 'similarity' ? 'Similar Answers case' : 'Manual case'} · {label(entry.status)}</p>
      {entry.escalatedToAdminAt ? (
        <p className="text-sm text-muted">Escalated to admin · <time dateTime={entry.escalatedToAdminAt}>
          {time.format(new Date(entry.escalatedToAdminAt))}
        </time></p>
      ) : <Button size="sm" loading={busy} onClick={() => setConfirm(true)}>Escalate to admin</Button>}
      {error && <Notice tone="error" title="Could not escalate case">{error}</Notice>}
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={escalate}
        title="Escalate this case to the platform admin?" confirmLabel="Escalate"
        body="The case will appear in the admin integrity queue." />
    </div>
  )
}

function RecordedDecision({ value, published }: { value: RecordedIntegrityDecision; published: boolean }) {
  const outcome = {
    accept: 'Attempt accepted without penalty.',
    penalty: `${value.penaltyPoints} points deducted.`,
    cancel: 'Attempt cancelled.',
  }[value.decision]
  return (
    <Notice tone="success" title="Decision recorded">
      <p>{outcome} {published ? 'Results have been published.' : 'The student sees the outcome when results are published.'}</p>
      {value.comment && <p className="mt-2 break-words whitespace-pre-wrap">{value.comment}</p>}
    </Notice>
  )
}

function DecisionForm({ student, attemptId, disabled, openCaseCount, onSaved, onConflict }: {
  student: string
  attemptId: string
  disabled: boolean
  /** Every open case is resolved by this one decision. */
  openCaseCount: number
  onSaved: (decision: RecordedIntegrityDecision) => void
  onConflict: (message: string) => void
}) {
  const toast = useToast()
  const [decision, select] = useState<IntegrityDecisionType>('accept')
  const [points, setPoints] = useState('')
  const [comment, setComment] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  const penalty = Number(points)
  const validPenalty = /^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(points) && penalty >= 0.01 && penalty <= 9999.99
  const allowed = !disabled && (decision === 'accept' || comment.trim().length > 0) && (decision !== 'penalty' || validPenalty)

  async function record() {
    if (!allowed || pending.current) return
    const controller = new AbortController()
    pending.current = controller
    const body: RecordIntegrityDecisionRequest = {
      decision, comment: comment.trim(), ...(decision === 'penalty' && { penaltyPoints: penalty }),
    }
    try {
      const saved = await api<RecordedIntegrityDecision>(`/attempts/${encodeURIComponent(attemptId)}/integrity-decision`, {
        method: 'POST', body, signal: controller.signal,
      })
      onSaved(saved)
      toast.show({ tone: 'success', title: 'Integrity decision recorded', body: student })
    } catch (err) {
      if (controller.signal.aborted) return
      setConfirm(false)
      if (err instanceof ApiError && [403, 404, 409].includes(err.status)) onConflict(err.message)
      else setError(err instanceof ApiError ? err : new Error('Try recording the decision again.'))
    } finally {
      pending.current = null
    }
  }

  return (
    <>
      {openCaseCount > 1 && <div className="mb-4">
        <Notice tone="warning" title={`${student} has ${openCaseCount} open cases`}>
          One decision resolves all of them. For a penalty, enter the total points for every case together.
        </Notice>
      </div>}
      {error && <Notice tone="error" title="Could not record decision">{error.message}</Notice>}
      <fieldset disabled={disabled} className="space-y-3">
        <legend className="sr-only">Integrity decision</legend>
        {choices.map(([value, title, desc]) => (
          <Radio key={value} name="integrity-decision" checked={value === decision}
            onChange={() => { setError(null); select(value) }} label={title} desc={desc} />
        ))}
        {decision === 'penalty' && <div className={openCaseCount > 1 ? 'w-48' : 'w-32'}>
          <Field label="Points" hint={openCaseCount > 1 ? `Total for all ${openCaseCount} cases.` : undefined} error={fieldErrors.penaltyPoints ?? (points && !validPenalty ? 'Enter 0.01 to 9999.99 points with up to two decimal places.' : undefined)}>
            <Input type="number" min="0.01" max="9999.99" step="0.01"
              className="font-mono" value={points} onChange={(event) => setPoints(event.target.value)} />
          </Field>
        </div>}
        <Field label="Reason for the record"
          error={fieldErrors.comment}
          hint={decision === 'accept' ? 'Optional.' : 'Required. Visible when results are published.'}>
          <Textarea value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} />
        </Field>
      </fieldset>
      <Button variant={decision === 'accept' ? 'primary' : 'danger'} className="mt-4 w-full"
        disabled={!allowed} onClick={() => { setError(null); setConfirm(true) }}>Record decision</Button>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={record} danger={decision !== 'accept'}
        title="Record this decision?" confirmLabel="Record"
        body={`${student} · ${decision === 'accept' ? 'Accept without penalty' : decision === 'penalty'
          ? `Deduct ${penalty} points` : 'Cancel attempt'}. The decision is logged in the audit trail.`} />
    </>
  )
}
