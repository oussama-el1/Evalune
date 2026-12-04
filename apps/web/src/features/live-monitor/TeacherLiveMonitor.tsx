import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import type { LiveSessionResponse } from '@evalune/contracts'
import { Button, Icon, Notice, Panel, Spinner, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { examStatusLabel } from '@/components/exam/ExamStatusChip'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { getOwnedExam } from '@/features/exam-settings/draft-exam-api'
import { useLocationRule } from '@/features/exam-settings/use-location-rule'
import { ApiError } from '@/lib/api'
import { isMonitorableStatus, readLiveSession } from './api'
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
    if (exam.organizationId !== organizationId) {
      throw new ApiError(403, 'FORBIDDEN', 'Select this exam’s organization to view its monitor.')
    }
    return { exam, ...await readLiveSession(examId, signal) }
  }, [examId, organizationId])
  const { data, error, refreshing, online, refresh } = useLiveRead(load, 15_000)
  const paused = !online || !!error
  const canMonitor = !!data && data.summary.canMonitor && isMonitorableStatus(data.summary.status)
  const roomExam = data?.exam.type === 'on_site' && canMonitor && !paused ? data.exam.id : undefined
  const location = useLocationRule(roomExam).read

  if (!data) {
    if (online && (refreshing || !error)) {
      return <div role="status" className="flex items-center gap-2"><Spinner /> Loading live monitor…</div>
    }
    return (
      <Notice tone="error" title={online ? 'Live monitor unavailable' : 'Connection lost'}
        action={<Button disabled={!online || refreshing} onClick={refresh}>Retry monitor</Button>}>
        {online ? (error instanceof Error ? error.message : 'The session could not be loaded.') : 'Reconnect to Evalune to load this monitor.'}
        <div className="mt-2"><LinkButton to="/teacher/live" size="sm">Back to live sessions</LinkButton></div>
      </Notice>
    )
  }

  const { exam, summary, receivedAt } = data
  const header = {
    ...exam,
    code: exam.status === 'draft' ? null : exam.code,
    title: summary.title,
    status: summary.status,
    windowStartsAt: summary.windowStartsAt,
    windowEndsAt: summary.windowEndsAt,
  }

  return (
    <div className="min-w-0 space-y-5">
      <title>{`${summary.title} · Live monitor · Evalune`}</title>
      <ExamHeader exam={header} active="monitor" actions={roomExam && location.status === 'ready' && location.rule?.roomCodeEnabled
        ? <LinkButton variant="primary" icon="projector" to={`${examOverviewPath(exam.id)}/room-code`}>Projector code</LinkButton>
        : undefined} />
      {paused && (
        <Notice tone="error" title={!online ? 'Connection lost' : 'Session updates paused'}
          action={<Button icon="refresh" size="sm" disabled={!online || refreshing} onClick={refresh}>
            {refreshing ? 'Reconnecting…' : 'Reconnect'}
          </Button>}>
          Showing the last verified session summary. This browser could not refresh it.
        </Notice>
      )}
      <SessionStatusBar summary={summary} receivedAt={receivedAt} paused={paused} refreshing={refreshing} refresh={refresh} />
      {canMonitor ? <MonitorStudents /> : (
        <Notice tone="info" title="Live monitoring is unavailable for this exam">
          Current lifecycle status is {examStatusLabel(summary.status)}.
        </Notice>
      )}
    </div>
  )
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

function MonitorStudents() {
  return (
    <div className="space-y-5">
      <dl aria-label="Participant statistics" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        {metrics.map(([label, icon]) => (
          <div key={label} className="min-w-0 bg-surface px-4 py-3">
            <dt className="flex items-center gap-1.5 text-meta text-muted"><Icon name={icon} size={14} />{label}</dt>
            <dd className="mt-1 text-section text-muted"><span aria-hidden="true">—</span><span className="sr-only">Unavailable</span></dd>
          </div>
        ))}
      </dl>
      <Panel title="Students" sub="Participant monitoring unavailable">
        <p className="py-6 text-center text-body text-muted">
          Student status, answered questions, connection, integrity alerts, and teacher controls are unavailable for this session.
        </p>
      </Panel>
    </div>
  )
}
