import { useEffect, useState, type ReactNode } from 'react'
import type {
  IntegrityEventType, IntegritySeverity, LiveAttemptEvent, LiveMonitorAttempt, LiveSessionResponse,
} from '@evalune/contracts'
import { Button, Drawer, Notice, Spinner, cx } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { attemptIntegrityReportPath } from '@/features/integrity-reports/integrity-review-ui'
import { readAttemptEvents } from './api'
import { availableInterventions, interventionLabels, type InterventionSelection } from './TeacherInterventionControls'

const clockTime = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })

const eventText: Record<IntegrityEventType, string> = {
  FULLSCREEN_EXIT: 'Left full screen.',
  TAB_HIDDEN: 'The exam tab was hidden.',
  WINDOW_BLUR: 'The exam window lost focus.',
  COPY_ATTEMPT: 'Tried to copy.',
  PASTE_ATTEMPT: 'Tried to paste.',
  CUT_ATTEMPT: 'Tried to cut.',
  CONTEXT_MENU: 'Opened the right-click menu.',
  SELECT_ATTEMPT: 'Tried to select text.',
  PRINT_ATTEMPT: 'Tried to print.',
  SHORTCUT_BLOCKED: 'A blocked keyboard shortcut was pressed.',
  SECOND_SCREEN: 'A second screen was detected.',
  WINDOW_TOO_SMALL: 'The window was made too small.',
  SECOND_SESSION: 'Another browser tried to open this attempt.',
  DISCONNECTED: 'The connection was lost.',
  RECONNECTED: 'The connection came back.',
  OUT_OF_AREA: 'Outside the exam area.',
  SIMILAR_ANSWERS: 'Answers similar to another student’s.',
}

const severityDot: Record<IntegritySeverity, string> = {
  high: 'bg-oxide', medium: 'bg-signal', low: 'bg-ocean', info: 'bg-ocean',
}

type Events = { key: string; status: 'loading' } | { key: string; status: 'ready'; events: LiveAttemptEvent[] } | { key: string; status: 'error' }

/** Design TeacherLiveMonitor drawer: one student's state, integrity timeline and actions. */
export function StudentAttemptDrawer({ examId, row, session, onSite, disabled, timeLeft, status, select, close }: {
  examId: string
  row: LiveMonitorAttempt
  session: LiveSessionResponse
  onSite: boolean
  disabled: boolean
  timeLeft: string
  status: ReactNode
  select: (value: InterventionSelection) => void
  close: () => void
}) {
  const actions = availableInterventions(row, session, onSite)
  const student = { attemptId: row.attemptId, studentName: row.studentName }
  const act = (action: InterventionSelection['action']) => () => select({ action, student })
  const primary = actions.find(action => action === 'unlock' || action === 'admit')

  return <Drawer open onClose={close} title={row.studentName}
    footer={<>
      {actions.includes('message') && <Button icon="message" disabled={disabled} onClick={act('message')}>Message</Button>}
      {actions.includes('add-time') && <Button icon="clock" disabled={disabled} onClick={act('add-time')}>Add time</Button>}
      {primary && <Button variant="primary" icon={primary === 'unlock' ? 'unlock' : 'check'} disabled={disabled}
        onClick={act(primary)}>{interventionLabels[primary]}</Button>}
    </>}>
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 text-[14px]">
        <Fact label="Status">{status}</Fact>
        <Fact label="Time left"><span className="tnum font-mono">{timeLeft}</span></Fact>
        <Fact label="Answered"><span className="tnum font-mono">{row.answeredCount}/{row.questionCount}</span></Fact>
        <Fact label="Updated">{clockTime.format(new Date(session.serverTime))}</Fact>
      </dl>
      <Timeline examId={examId} row={row} />
      <Notice tone="info" title="Alerts are signals, not proof">Review the full report before making a decision.</Notice>
      <div className="flex flex-wrap gap-2">
        <LinkButton size="sm" to={attemptIntegrityReportPath(examId, row.attemptId)}>Full integrity report</LinkButton>
        {actions.includes('force-submit') && <Button size="sm" variant="danger" disabled={disabled} onClick={act('force-submit')}>Force submit</Button>}
        {actions.includes('lock') && <Button size="sm" variant="tertiary" icon="lock" disabled={disabled} onClick={act('lock')}>Lock</Button>}
      </div>
    </div>
  </Drawer>
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div>
    <dt className="text-meta text-muted">{label}</dt>
    <dd className="mt-0.5">{children}</dd>
  </div>
}

function Timeline({ examId, row }: { examId: string; row: LiveMonitorAttempt }) {
  const key = JSON.stringify([row.attemptId, row.status, row.violationCount, row.latestAlert?.occurredAt])
  const [events, setEvents] = useState<Events>({ key, status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    readAttemptEvents(examId, row.attemptId, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setEvents({ key, status: 'ready', events: data.events }) },
      () => { if (!controller.signal.aborted) setEvents({ key, status: 'error' }) },
    )
    return () => controller.abort()
  }, [examId, row.attemptId, key])

  return <section aria-label="Event timeline">
    <h3 className="mb-2 text-meta font-medium">Event timeline</h3>
    <TimelineBody events={events} />
  </section>
}

function TimelineBody({ events }: { events: Events }) {
  if (events.status === 'loading') return <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Loading events…</p>
  if (events.status === 'error') return <p role="alert" className="text-meta text-oxide">Could not load the events. Close and open again to retry.</p>
  if (events.events.length === 0) return <p className="text-meta text-muted">No integrity events.</p>
  return <ol className="ml-1.5 space-y-3 border-l border-line">
    {events.events.map(event => (
      <li key={event.id} className="relative pl-4">
        <span aria-hidden="true" className={cx('absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full', severityDot[event.severity])} />
        <p className="font-mono text-[12px]">{clockTime.format(new Date(event.occurredAt))} · {event.type}</p>
        <p className="text-[13px] text-muted">{describe(event)}</p>
      </li>
    ))}
  </ol>
}

function describe(event: LiveAttemptEvent): string {
  const seconds = event.durationMs ? ` For ${Math.max(1, Math.round(event.durationMs / 1000))} s.` : ''
  const counted = event.countsAsViolation ? ' Counted as a violation.' : ''
  return `${eventText[event.type]}${seconds}${counted}`
}
