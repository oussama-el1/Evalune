import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { AttemptStatus, type LiveSessionResponse, type LiveMonitorPage } from '@evalune/contracts'
import { Avatar, Button, Chip, Dialog, Icon, Notice, Spinner, cx, type ChipTone, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { examStatusLabel } from '@/components/exam/ExamStatusChip'
import { getOwnedExam } from '@/features/exam-settings/draft-exam-api'
import { useLocationRule } from '@/features/exam-settings/use-location-rule'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { endLiveSession, readLiveAttempts } from './api'
import { useMonitorRealtime } from './use-monitor-realtime'
import { TeacherInterventionActions, TeacherInterventionDialog, type InterventionSelection } from './TeacherInterventionControls'
import { useLiveRead, useLiveTeacherScope } from './use-live-read'
import { roomCodePath } from './live-sessions-data'
import { StudentAttemptDrawer } from './StudentAttemptDrawer'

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
  const [openAttemptId, setOpenAttemptId] = useState<string | null>(null)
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
  const roomExam = exam.type === 'on_site' && (session?.status === 'published' || session?.status === 'open') ? exam.id : undefined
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
          ? <LinkButton icon="projector" to={roomCodePath(exam.id)}>Room code</LinkButton>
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
        <StudentsPanel live={session?.status === 'open'
          ? (!online || error ? 'paused' : socket === 'ready' ? 'live' : 'polling') : null}
          actions={<div className="flex flex-wrap items-center gap-2">
            <SearchField value={search} onChange={value => { setSearch(value); setPage(1) }} />
            <StatusSelect value={status} onChange={value => { setStatus(value); setPage(1) }} />
            {canBroadcast && (
              <Button size="sm" icon="message" disabled={!online || Boolean(error)}
                onClick={() => { setInterventionResult(''); setIntervention({ action: 'message' }) }}>Message all</Button>
            )}
            {session?.status === 'open' && <EndSession examId={exam.id} disabled={!online || Boolean(error)}
              onEnded={value => { setEnded(value); refresh() }} />}
          </div>}>
          {!matching ? <p role="status" className="py-10 text-center text-muted">Loading matching students…</p>
            : data.attempts.length > 0 ? <AttemptTable attempts={data.attempts} session={session ?? data.session}
                onSite={exam.type === 'on_site'} disabled={!online || Boolean(error)}
                select={value => { setInterventionResult(''); setIntervention(value) }} open={setOpenAttemptId} />
              : <EmptyStudents filtered={Boolean(searchTerm || status)} />}
          {matching && pages > 1 && <div className="flex items-center justify-end gap-3 border-t border-line px-4 py-3 text-meta">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <span>Page {page} of {pages}</span>
            <Button size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>}
        </StudentsPanel>
        <OpenStudent attemptId={openAttemptId} attempts={data.attempts} examId={exam.id} session={session ?? data.session}
          onSite={exam.type === 'on_site'} disabled={!online || Boolean(error)} close={() => setOpenAttemptId(null)}
          select={value => { setInterventionResult(''); setIntervention(value) }} />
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
    <Button size="sm" variant="danger" icon="stop" disabled={disabled} onClick={() => { setError(undefined); setOpen(true) }}>End exam</Button>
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
  return <dl aria-label="Participant statistics" className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
    {metrics.map(([label, icon], index) => (
      <div key={label} className="min-w-0 bg-surface px-5 py-4">
        <dt className="flex items-center gap-1.5 text-meta text-muted"><Icon name={icon} size={14} />{label}</dt>
        <dd className="tnum mt-1 font-mono text-[26px] font-medium leading-8 text-ink">{values[index]}</dd>
      </div>
    ))}
  </dl>
}

const statusLook: Record<AttemptStatus, [ChipTone, IconName]> = {
  invited: ['neutral', 'invite'], ready: ['info', 'check'], in_progress: ['success', 'play'],
  disconnected: ['warning', 'wifiOff'], locked: ['error', 'lock'], submitted: ['brand', 'send'],
  flagged: ['error', 'flag'], graded: ['neutral', 'grading'],
}

function AttemptStatusChip({ status }: { status: AttemptStatus }) {
  const [tone, icon] = statusLook[status]
  return <Chip tone={tone} icon={icon}>{statusLabels[status]}</Chip>
}

type LiveState = 'live' | 'polling' | 'paused'

/** The Students panel; its title carries the live dot only while the exam is Open, as in the design. */
function StudentsPanel({ live, actions, children }: { live: LiveState | null; actions: ReactNode; children: ReactNode }) {
  return <section aria-labelledby="monitor-students" className="rounded-[10px] border border-line bg-surface">
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-2">
      <h2 id="monitor-students" className="flex items-center gap-2 text-card font-semibold text-ink">
        Students{live && <LiveIndicator state={live} />}
      </h2>
      {actions}
    </div>
    {children}
  </section>
}

function OpenStudent({ attemptId, attempts, examId, session, onSite, disabled, select, close }: {
  attemptId: string | null
  attempts: LiveMonitorPage['attempts']
  examId: string
  session: LiveSessionResponse
  onSite: boolean
  disabled: boolean
  select: (value: InterventionSelection) => void
  close: () => void
}) {
  const row = attempts.find(attempt => attempt.attemptId === attemptId)
  if (!row) return null
  return <StudentAttemptDrawer examId={examId} row={row} session={session} onSite={onSite} disabled={disabled}
    timeLeft={timeLeft(row, session)} status={<AttemptStatusChip status={row.status} />} select={select} close={close} />
}

function LiveIndicator({ state }: { state: LiveState }) {
  const paused = state === 'paused'
  // Raised 2px so the dot and label share the visual centre of the larger "Students" title.
  return <span className={cx('flex -translate-y-0.5 items-center gap-1 text-meta font-normal', paused ? 'text-oxide' : 'text-leaf')}>
    <span aria-hidden="true" className={cx('h-2 w-2 translate-y-px rounded-full', paused ? 'bg-oxide' : 'animate-pulse bg-leaf')} />
    {paused ? 'Paused' : state === 'live' ? 'Live' : 'Refreshing'}
  </span>
}

const fieldClasses = 'h-9 rounded-lg border border-line-strong bg-surface text-[14px] text-ink focus:border-ever focus:outline-none focus:ring-2 focus:ring-ever/15'

function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <span className="relative inline-flex">
    <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
    <input type="search" aria-label="Search students" placeholder="Search name" maxLength={120} value={value}
      className={cx(fieldClasses, 'w-48 pl-9 pr-3')} onChange={event => onChange(event.target.value)} />
  </span>
}

function StatusSelect({ value, onChange }: { value: StatusFilter; onChange: (value: StatusFilter) => void }) {
  return <span className="relative inline-flex">
    <select aria-label="Filter students" value={value} className={cx(fieldClasses, 'cursor-pointer appearance-none pl-3 pr-9')}
      onChange={event => onChange(event.target.value as StatusFilter)}>
      <option value="">All statuses</option>
      <option value="alerts">Alerts</option>
      {Object.values(AttemptStatus).map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
    </select>
    <Icon name="chevronD" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
  </span>
}

function EmptyStudents({ filtered }: { filtered: boolean }) {
  if (filtered) return <p className="py-10 text-center text-muted">No students match these filters.</p>
  return <div className="p-12 text-center">
    <p className="font-medium">No one has joined yet</p>
    <p className="text-[14px] text-muted">Students appear here when they prepare their attempt.</p>
  </div>
}

const headClasses = 'h-10 whitespace-nowrap border-b border-line bg-surface-2 px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-muted'
const cellClasses = 'h-12 whitespace-nowrap border-b border-line px-4 text-[14px] text-ink-2'

function AttemptTable({ attempts, session, onSite, disabled, select, open }: {
  attempts: LiveMonitorPage['attempts']
  session: LiveSessionResponse
  onSite: boolean
  disabled: boolean
  select: (value: InterventionSelection) => void
  open: (attemptId: string) => void
}) {
  const area = useFitToWindow<HTMLDivElement>()
  return <div ref={area} className="max-h-[max(20rem,calc(100dvh-9rem))] overflow-auto">
    <table aria-label="Student attempts" className="w-full border-collapse">
      <thead className="sticky top-0 z-10 shadow-[0_1px_0_var(--line)]"><tr>
        {['Student', 'Status', 'Progress', 'Time left', 'Connection', 'Violations', 'Last alert'].map(label =>
          <th key={label} scope="col" className={headClasses}>{label}</th>)}
        <th scope="col" className={cx(headClasses, 'text-right')}>Actions</th>
      </tr></thead>
      <tbody>{attempts.map(attempt => (
        <tr key={attempt.attemptId} onClick={() => open(attempt.attemptId)}
          className={cx('cursor-pointer hover:bg-surface-2', attempt.status === 'locked' && 'bg-oxide-100/40')}>
          <th scope="row" className={cx(cellClasses, 'text-left font-medium text-ink')}>
            <span className="flex items-center gap-3">
              <Avatar name={attempt.studentName} src={attempt.studentAvatarUrl} size={28} />
              {attempt.studentName}
            </span>
          </th>
          <td className={cellClasses}><AttemptStatusChip status={attempt.status} /></td>
          <td className={cellClasses}><ProgressCell answered={attempt.answeredCount} total={attempt.questionCount} /></td>
          <td className={cx(cellClasses, 'tnum font-mono text-[13px]')}>{timeLeft(attempt, session)}</td>
          <td className={cellClasses}><ConnectionCell status={attempt.status} /></td>
          <td className={cx(cellClasses, 'tnum font-mono text-[13px]')}>{attempt.violationCount}</td>
          <td className={cellClasses}><LastAlert alert={attempt.latestAlert} /></td>
          <td className={cx(cellClasses, 'text-right')}>
            <TeacherInterventionActions row={attempt} session={session} onSite={onSite} disabled={disabled} select={select}
              open={() => open(attempt.attemptId)} />
          </td>
        </tr>
      ))}</tbody>
    </table>
  </div>
}

function timeLeft(attempt: LiveMonitorPage['attempts'][number], session: LiveSessionResponse): string {
  const running = attempt.status === 'in_progress' || attempt.status === 'disconnected' || attempt.status === 'locked'
  if (!running || !attempt.endsAt) return '—'
  return formatRemaining(Math.max(0, Date.parse(attempt.endsAt) - Date.parse(session.serverTime)))
}

function ProgressCell({ answered, total }: { answered: number; total: number }) {
  const percent = total > 0 ? Math.min(100, (answered / total) * 100) : 0
  return <div className="flex items-center gap-2">
    <div aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-line">
      <div className="h-full bg-ever transition-all" style={{ width: `${percent}%` }} />
    </div>
    <span className="tnum font-mono text-[12px]">{answered}/{total}</span>
  </div>
}

function ConnectionCell({ status }: { status: AttemptStatus }) {
  if (status === 'in_progress') return <span className="flex items-center gap-1.5 text-leaf"><Icon name="wifi" size={14} />Online</span>
  if (status === 'disconnected') return <span className="flex items-center gap-1.5 text-oxide"><Icon name="wifiOff" size={14} />Offline</span>
  return <span className="text-muted">—</span>
}

function LastAlert({ alert }: { alert: LiveMonitorPage['attempts'][number]['latestAlert'] }) {
  if (!alert) return <span className="text-muted">—</span>
  return <div className="flex flex-col gap-1">
    <span className="font-mono text-[12px] text-oxide first-letter:uppercase">
      {alert.type.replaceAll('_', ' ').toLowerCase()}
    </span>
    <time dateTime={alert.occurredAt} className="whitespace-nowrap text-meta text-muted">
      {verificationTime.format(new Date(alert.occurredAt))}
    </time>
  </div>
}
