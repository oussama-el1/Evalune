import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import type {
  IntegrityDecisionType, IntegritySeverity, RecordedIntegrityDecision, TeacherIntegrityReport,
} from '@evalune/contracts'
import { Button, Chip, ConfirmDialog, EmptyState, Field, Input, Notice, Panel, Radio, Spinner, Textarea, type ChipTone } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { useToast } from '@/components/toast/ToastProvider'
import { api, ApiError } from '@/lib/api'

const severityTone: Record<IntegritySeverity, ChipTone> = { high: 'error', medium: 'warning', low: 'info', info: 'info' }
const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const label = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).replaceAll('_', ' ')
const choices = [
  ['accept', 'Accept attempt', 'No penalty. Events stay in the record.'],
  ['penalty', 'Apply a penalty', 'Deduct points from the final score.'],
  ['cancel', 'Cancel attempt', 'The attempt receives no score.'],
] as const

export function TeacherIntegrityReportPage() {
  const { examId, attemptId } = useParams()
  if (!examId || !attemptId) return <Notice tone="error" title="Integrity report unavailable" />
  return <Report key={`${examId}/${attemptId}`} examId={examId} attemptId={attemptId} />
}

function Report({ examId, attemptId }: { examId: string; attemptId: string }) {
  const [report, setReport] = useState<TeacherIntegrityReport>()
  const [error, setError] = useState('')
  const [request, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        const data = await api<TeacherIntegrityReport>(`/attempts/${encodeURIComponent(attemptId)}/integrity-report`, { signal: controller.signal })
        if (controller.signal.aborted) return
        if (data.exam.id !== examId) {
          setError('This attempt belongs to another exam.')
          return
        }
        setReport(data)
      } catch (err) {
        if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : 'Try loading the report again.')
      }
    }
    void read()
    return () => controller.abort()
  }, [attemptId, examId, request])

  if (error) return <Notice tone="error" title="Could not load integrity report" action={
    <Button size="sm" onClick={() => { setError(''); retry(request + 1) }}>Retry</Button>
  }>{error}</Notice>
  if (!report) return <div role="status" className="flex items-center gap-2 p-5 text-muted"><Spinner /> Loading integrity report…</div>

  const { student, timeline, decision, status, policy, score, violationCount } = report
  const policyText = policy.violationRule === 'warn_only'
    ? 'Warn only'
    : `${policy.violationRule === 'lock_after' ? 'Lock' : 'Auto-submit'} after ${policy.violationThreshold}`

  return (
    <>
      <ExamHeader exam={report.exam} active="grading" />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title={`Integrity report · ${student.name}`}
          sub={`${student.id} · ${timeline.length} events · ${violationCount} violations`} padded={false}>
          {timeline.length === 0 ? <EmptyState title="No evidence recorded" body="Saved events and checks for this attempt will appear here." /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead className="text-muted">
                  <tr>{['Time', 'Event', 'Severity', 'Duration', 'Detail'].map((column) => (
                    <th key={column} scope="col" className="px-4 py-3 font-medium">{column}</th>
                  ))}</tr>
                </thead>
                <tbody>{timeline.map((entry) => (
                  <tr key={entry.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3 font-mono">
                      <time dateTime={entry.occurredAt} title={new Date(entry.occurredAt).toLocaleString()}>
                        {time.format(new Date(entry.occurredAt))}
                      </time>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px]">{entry.type}</td>
                    <td className="px-4 py-3">{entry.severity ? (
                      <Chip tone={severityTone[entry.severity]} icon={entry.severity === 'high' ? 'alert' : 'info'}>{label(entry.severity)}</Chip>
                    ) : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono">{entry.durationMs === null ? '—' : `${entry.durationMs / 1000} s`}</td>
                    <td className="px-4 py-3 text-ink-2">{entry.detail}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Panel>
        <aside className="space-y-6">
          <Panel title="Context">
            <dl className="space-y-2 text-[14px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">Status</dt>
                <dd><Chip tone={status === 'locked' || status === 'flagged' ? 'warning' : 'neutral'}>{label(status)}</Chip></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Score before decision</dt>
                <dd className="font-mono">{score ? `${score.total}/${score.max}` : 'Pending'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Policy</dt><dd>{label(policy.securityLevel)} · {policyText}</dd></div>
            </dl>
          </Panel>
          <Panel title="Decision">
            {decision ? <RecordedDecision value={decision} /> : (
              <DecisionForm attemptId={attemptId} student={student.name} enabled={report.canRecordDecision} onSaved={(saved) =>
                setReport({ ...report, decision: saved, canRecordDecision: false })} />
            )}
          </Panel>
        </aside>
      </div>
    </>
  )
}

function RecordedDecision({ value }: { value: RecordedIntegrityDecision }) {
  const outcome = {
    accept: 'Attempt accepted without penalty.',
    penalty: `${value.penaltyPoints} points deducted.`,
    cancel: 'Attempt cancelled.',
  }[value.decision]
  return (
    <Notice tone="success" title="Decision recorded">
      <p>{outcome} The student sees the outcome when results are published.</p>
      {value.comment && <p className="mt-2 break-words whitespace-pre-wrap">{value.comment}</p>}
    </Notice>
  )
}

function DecisionForm({ student, attemptId, enabled, onSaved }: {
  student: string
  attemptId: string
  enabled: boolean
  onSaved: (decision: RecordedIntegrityDecision) => void
}) {
  const toast = useToast()
  const [decision, select] = useState<IntegrityDecisionType>('accept')
  const [points, setPoints] = useState('5')
  const [comment, setComment] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  const penalty = Number(points)
  const validPenalty = /^\d+(\.\d{1,2})?$/.test(points) && penalty > 0 && penalty <= 9999.99
  const allowed = enabled && (decision === 'accept' || comment.trim()) && (decision !== 'penalty' || validPenalty)

  async function record() {
    if (!allowed) return
    try {
      const saved = await api<RecordedIntegrityDecision>(`/attempts/${encodeURIComponent(attemptId)}/integrity-decision`, {
        method: 'POST',
        body: { decision, comment: comment.trim(), ...(decision === 'penalty' && { penaltyPoints: penalty }) },
      })
      onSaved(saved)
      toast.show({ tone: 'success', title: 'Integrity decision recorded', body: student })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Try recording the decision again.')
      setConfirm(false)
    }
  }

  return (
    <>
      {!enabled && <Notice tone="info" title="Decision unavailable">Decisions require a submitted attempt in a closed exam or an exam in review, and an active organization.</Notice>}
      {error && <Notice tone="error" title="Could not record decision">{error}</Notice>}
      <fieldset disabled={!enabled} className="space-y-3">
        <legend className="sr-only">Integrity decision</legend>
        {choices.map(([value, title, desc]) => (
          <Radio key={value} name="integrity-decision" checked={value === decision}
            onChange={() => select(value)} label={title} desc={desc} />
        ))}
        {decision === 'penalty' && <div className="w-32">
          <Field label="Points">
            <Input type="number" min="0.01" max="9999.99" step="0.01"
              className="font-mono" value={points} onChange={(event) => setPoints(event.target.value)} />
          </Field>
        </div>}
        <Field label="Reason for the record"
          hint={decision === 'accept' ? 'Optional.' : 'Required. Visible when results are published.'}>
          <Textarea value={comment} maxLength={2000} onChange={(event) => setComment(event.target.value)} />
        </Field>
      </fieldset>
      <Button variant={decision === 'accept' ? 'primary' : 'danger'} className="mt-4 w-full"
        disabled={!allowed} onClick={() => { setError(''); setConfirm(true) }}>Record decision</Button>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={record} danger={decision !== 'accept'}
        title="Record this decision?" confirmLabel="Record"
        body={`${student} · ${decision === 'accept' ? 'Accept without penalty' : decision === 'penalty'
          ? `Deduct ${penalty} points` : 'Cancel attempt'}. The decision is logged in the audit trail.`} />
    </>
  )
}
