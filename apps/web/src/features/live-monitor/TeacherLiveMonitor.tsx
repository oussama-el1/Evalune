import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { AttemptStatus, type LiveSessionResponse, type LiveMonitorPage } from '@evalune/contracts'
import { Button, Chip, Dialog, Icon, Notice, Panel, Spinner, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { examStatusLabel } from '@/components/exam/ExamStatusChip'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { getOwnedExam } from '@/features/exam-settings/draft-exam-api'
import { useLocationRule } from '@/features/exam-settings/use-location-rule'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { endLiveSession, readLiveAttempts } from './api'
import { useMonitorRealtime } from './use-monitor-realtime'
import { TeacherInterventionActions, TeacherInterventionDialog, type InterventionSelection } from './TeacherInterventionControls'
import { useLiveRead, useLiveTeacherScope } from './use-live-read'

const metrics = [
  ['In progress', 'play'], ['Submitted', 'check'], ['Not started', 'clock'],
  ['Disconnected', 'wifiOff'], ['Locked', 'lock'], ['Alerts', 'alert'],
] satisfies [string, IconName][]
const verificationTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'medium' })

export function TeacherLiveMonitor() {
  const { examId } = useParams<'examId'>()
  const scope = useLiveTeacherScope()
  if (!scope || !examId) return null
  if (!scope.organization) return <Notice tone="warning" title="Choose an organization">Select the exam’s organization to view its monitor.</Notice>
  return <Monitor key={`${scope.key}:${examId}`} examId={examId} organizationId={scope.organization.id} />
}

function Monitor({ examId, organizationId }: { examId: string; organizationId: string }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const exam = await getOwnedExam(examId, signal)
    if (exam.organizationId !== organizationId || exam.status === 'draft') {
      throw new ApiError(404, 'NOT_FOUND', 'This monitor is unavailable in the selected organization.')
    }
    return exam
  }, [examId, organizationId])
  const { data: exam, error, refreshing, online, refresh } = useLiveRead(load)

  if (!exam) {
    if (online && refreshing) {
      return <div role="status" className="flex items-center gap-2"><Spinner /> Loading live monitor…</div>
    }
    return <Notice tone="error" title={online ? 'Live monitor unavailable' : 'Connection lost'}
      action={<Button disabled={!online || refreshing} onClick={refresh}>Retry monitor</Button>}>
      {error instanceof Error ? error.message : 'Reconnect to Evalune to load this monitor.'}
      <div className="mt-2"><LinkButton to="/teacher/live" size="sm">Back to live sessions</LinkButton></div>
    </Notice>
  }

  return <MonitorSession exam={exam} />
}

type MonitorExam = Exclude<Awaited<ReturnType<typeof getOwnedExam>>, { status: 'draft' }>
type StatusFilter = AttemptStatus | 'alerts' | ''

function MonitorSession({ exam }: { exam: MonitorExam }) {
  const [search, setSearch] = useState('')
  const searchTerm = useDeferredValue(search)
  const [status, setStatus] = useState<StatusFilter>('')
  const [page, setPage] = useState(1)
  const [intervention, setIntervention] = useState<InterventionSelection | null>(null)
  const [interventionResult, setInterventionResult] = useState('')
  const query = JSON.stringify([searchTerm, status, page])
  const load = useCallback(async (signal: AbortSignal) => {
    const data = await readLiveAttempts(exam.id, {
      page, status: status && status !== 'alerts' ? status : undefined, alerts: status === 'alerts', search: searchTerm,
    }, signal)
    return { ...data, query }
  }, [exam.id, page, status, searchTerm, query])
  const { data, error, refreshing, online, refresh, invalidate } = useLiveRead(load, 3000)
  const socket = useMonitorRealtime(exam.id, online, invalidate)
  const [ended, setEnded] = useState<LiveSessionResponse | null>(null)
  const session = ended && data?.session.status === 'open' ? ended : data?.session
  const roomExam = exam.type === 'on_site' && session?.status === 'open' ? exam.id : undefined
  const location = useLocationRule(roomExam).read
  const canBroadcast = session && ['published', 'open'].includes(session.status)
    && (Date.parse(session.serverTime) >= Date.parse(session.windowStartsAt ?? '') - 15 * 60_000
      && Date.parse(session.serverTime) < Date.parse(session.windowEndsAt ?? '')
      || session.status === 'open' && Boolean(data && (data.counts.in_progress || data.counts.disconnected || data.counts.locked)))
  const matching = data?.query === query
  const pages = Math.max(1, Math.ceil((matching ? data.total : 0) / 50))
  useEffect(() => {
    if (matching && page > pages) setPage(pages)
  }, [matching, page, pages])

  return (
    <div className="min-w-0 space-y-5">
      <title>{`${exam.title} · Live monitor · Evalune`}</title>
      <ExamHeader exam={{ ...exam, status: session?.status ?? exam.status }} active="monitor"
        actions={roomExam && location.status === 'ready' && location.rule?.roomCodeEnabled
          ? <LinkButton variant="primary" icon="projector" to={`${examOverviewPath(exam.id)}/room-code`}>Projector code</LinkButton>
          : undefined} />
      {(!online || Boolean(error)) && <Notice tone="error" title={!online ? 'Connection lost' : 'Session updates paused'}
        action={<Button icon="refresh" size="sm" disabled={!online || refreshing} onClick={refresh}>Reconnect</Button>}>
        {data ? 'Showing the last verified snapshot. Student attempts continue on the server.'
          : error instanceof Error ? error.message : 'Reconnect to Evalune to load the monitor.'}
      </Notice>}
      {session && data && <SessionStatusBar summary={session} receivedAt={data.receivedAt}
        paused={!online || Boolean(error)} refreshing={refreshing} refresh={refresh} />}
      {!data && !error && online && <div role="status" className="flex items-center gap-2"><Spinner /> Loading students…</div>}
      {interventionResult && <div role="status" className="text-body">{interventionResult}</div>}
      {intervention && <TeacherInterventionDialog selection={intervention} examId={exam.id}
        disabled={!online} refresh={refresh} close={() => setIntervention(null)}
        onSuccess={message => { setIntervention(null); setInterventionResult(message) }} />}
      {data && <>
        <MonitorMetrics data={data} />
        <Panel title="Students" sub={!online || error ? 'Updates paused' : socket === 'ready' ? 'Live' : 'Refreshing every few seconds'}
          actions={<div className="flex flex-wrap items-center gap-2">
            <input aria-label="Search students" placeholder="Search name" maxLength={120} value={search}
              className="rounded-md border border-line px-3 py-2 text-body"
              onChange={event => { setSearch(event.target.value); setPage(1) }} />
            <select aria-label="Filter students" value={status} className="rounded-md border border-line px-3 py-2 text-body"
              onChange={event => { setStatus(event.target.value as StatusFilter); setPage(1) }}>
              <option value="">All statuses</option>
              <option value="alerts">Alerts</option>
              {Object.values(AttemptStatus).map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}
            </select>
            {canBroadcast && (
              <Button size="sm" disabled={!online || Boolean(error)}
                onClick={() => { setInterventionResult(''); setIntervention({ action: 'message' }) }}>Message all</Button>
            )}
            {session?.status === 'open' && <EndSession examId={exam.id} disabled={!online || Boolean(error)}
              onEnded={value => { setEnded(value); refresh() }} />}
          </div>}>
          {!matching ? <p role="status" className="py-6 text-center text-muted">Loading matching students…</p>
            : data.attempts.length > 0 ? <AttemptTable attempts={data.attempts} session={session ?? data.session}
                onSite={exam.type === 'on_site'} disabled={!online || Boolean(error)}
                select={value => { setInterventionResult(''); setIntervention(value) }} />
              : <p className="py-8 text-center text-muted">{searchTerm || status ? 'No students match these filters.'
                : 'No one has joined yet. Students appear here when they prepare their attempt.'}</p>}
          {matching && pages > 1 && <div className="mt-4 flex items-center justify-end gap-3 text-meta">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {pages}</span>
            <Button size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>}
        </Panel>
      </>}
    </div>
  )
}

const statusLabels: Record<AttemptStatus, string> = {
  invited: 'Invited', ready: 'Ready', in_progress: 'In progress', disconnected: 'Disconnected',
  locked: 'Locked', submitted: 'Submitted', flagged: 'Flagged', graded: 'Graded',
}

function EndSession({ examId, disabled, onEnded }: {
  examId: string; disabled: boolean; onEnded: (value: LiveSessionResponse) => void
}) {
  const [open, setOpen] = useState(false)
  const active = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  useLayoutEffect(() => () => active.current?.abort(), [])

  async function confirm() {
    if (active.current || disabled) return
    const controller = new AbortController()
    const auth = getAuthenticationGeneration()
    active.current = controller
    setPending(true)
    setError(undefined)
    const current = () => !controller.signal.aborted && auth === getAuthenticationGeneration()
    const timeout = AbortSignal.timeout(65_000)
    try {
      const session = await endLiveSession(examId, AbortSignal.any([controller.signal, timeout]))
      if (current()) onEnded(session)
    } catch (failure) {
      if (current()) setError(timeout.aborted
        ? 'The server did not confirm closure. Check the session status before retrying.'
        : failure instanceof Error ? failure.message : 'The request failed. Check the session before retrying.')
    } finally {
      if (active.current === controller) active.current = null
      if (current()) setPending(false)
    }
  }

  return <>
    <Button size="sm" variant="danger" disabled={disabled} onClick={() => { setError(undefined); setOpen(true) }}>End exam</Button>
    {open && <Dialog open title="End the exam for everyone?" onClose={() => { if (!pending) setOpen(false) }}
      footer={<>
        <Button disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
        <Button variant="danger" disabled={disabled || pending} loading={pending}
          onClick={() => void confirm()}>End exam</Button>
      </>}>
      <p>The server will submit saved answers for every started attempt and stop further entry. This cannot be undone.</p>
      {error && <p role="alert" className="mt-3 text-oxide">{error}</p>}
    </Dialog>}
  </>
}

function SessionStatusBar({ summary, receivedAt, paused, refreshing, refresh }: {
  summary: LiveSessionResponse; receivedAt: number; paused: boolean; refreshing: boolean; refresh: () => void
}) {
  const [now, setNow] = useState(() => performance.now())
  const boundary = summary.status === 'published' ? summary.windowStartsAt
    : summary.status === 'open' ? summary.windowEndsAt : null
  useEffect(() => {
    if (paused || boundary === null) return
    const tick = () => setNow(performance.now())
    tick()
    const timer = window.setInterval(tick, 1000)
    return () => window.clearInterval(timer)
  }, [boundary, paused, receivedAt])
  const estimatedServerTime = Date.parse(summary.serverTime) + Math.max(0, now - receivedAt)
  const remaining = boundary === null ? null : Date.parse(boundary) - estimatedServerTime

  return (
    <section aria-label="Session status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line pb-3 text-meta">
      <p className="font-medium text-ink">Session status · {examStatusLabel(summary.status)}</p>
      {!paused && remaining !== null && (remaining > 0 ? (
        <p role="timer" aria-live="off" className="text-muted">
          {summary.status === 'published' ? 'Until scheduled start' : 'Until the exam start window ends'} ·{' '}
          <span className="tabular-nums text-ink">{formatRemaining(remaining)}</span>
        </p>
      ) : (
        <p className="text-muted">{summary.status === 'published'
          ? 'Scheduled start reached. Waiting for the server to report Open.'
          : 'The exam start window has elapsed.'}</p>
      ))}
      <p className="text-muted">Last verified · <time dateTime={summary.serverTime}>{verificationTime.format(new Date(summary.serverTime))}</time></p>
      <Button className="shrink-0 sm:ml-auto" icon="refresh" size="sm" variant="tertiary"
        loading={refreshing} disabled={paused} onClick={refresh}>Refresh session</Button>
    </section>
  )
}

function formatRemaining(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((unit) => String(unit).padStart(2, '0')).join(':')
}

function MonitorMetrics({ data }: { data: LiveMonitorPage }) {
  const counts = data.counts
  const values = [
    counts.in_progress ?? 0, (counts.submitted ?? 0) + (counts.graded ?? 0) + (counts.flagged ?? 0),
    (counts.invited ?? 0) + (counts.ready ?? 0), counts.disconnected ?? 0, counts.locked ?? 0, data.alerted,
  ]
  return <dl aria-label="Participant statistics" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
    {metrics.map(([label, icon], index) => (
      <div key={label} className="min-w-0 bg-surface px-4 py-3">
        <dt className="flex items-center gap-1.5 text-meta text-muted"><Icon name={icon} size={14} />{label}</dt>
        <dd className="mt-1 font-mono text-section">{values[index]}</dd>
      </div>
    ))}
  </dl>
}

function AttemptTable({ attempts, session, onSite, disabled, select }: {
  attempts: LiveMonitorPage['attempts']
  session: LiveSessionResponse
  onSite: boolean
  disabled: boolean
  select: (value: InterventionSelection) => void
}) {
  return <div className="overflow-x-auto">
    <table aria-label="Student attempts" className="w-full text-left text-body">
      <thead><tr className="text-muted">
        {['Student', 'Status', 'Progress', 'Time left', 'Connection', 'Violations', 'Last alert', 'Actions'].map(label =>
          <th key={label} scope="col" className="p-3 font-medium">{label}</th>)}
      </tr></thead>
      <tbody>{attempts.map(attempt => {
        const { status, endsAt, latestAlert, answeredCount, questionCount } = attempt
        const running = status === 'in_progress' || status === 'disconnected' || status === 'locked'
        const timeLeft = running && endsAt ? formatRemaining(Math.max(0, Date.parse(endsAt) - Date.parse(session.serverTime))) : '—'
        return <tr key={attempt.attemptId} className="border-t border-line">
          <th scope="row" className="p-3 text-left font-medium">{attempt.studentName}</th>
          <td className="p-3"><Chip>{statusLabels[status]}</Chip></td>
          <td className="p-3">
            <div className="flex items-center gap-2">
              {questionCount > 0 && <progress aria-hidden="true" value={answeredCount} max={questionCount}
                className="h-1.5 w-16 accent-ever" />}
              <span className="font-mono">{answeredCount}/{questionCount}</span>
            </div>
          </td>
          <td className="p-3 font-mono">{timeLeft}</td>
          <td className="p-3">{status === 'disconnected' ? 'Offline' : status === 'in_progress' ? 'Session active' : '—'}</td>
          <td className="p-3 font-mono">{attempt.violationCount}</td>
          <td className="p-3">{latestAlert ? <span title={verificationTime.format(new Date(latestAlert.occurredAt))}>
            {latestAlert.type.replaceAll('_', ' ')}
          </span> : '—'}</td>
          <td className="p-3"><TeacherInterventionActions row={attempt} session={session} onSite={onSite} disabled={disabled} select={select} /></td>
        </tr>
      })}</tbody>
    </table>
  </div>
}
