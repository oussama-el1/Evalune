import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { TeacherExamListItem } from '@evalune/contracts'
import { Button, Chip, EmptyState, Icon, PageHeader, Panel, Segmented, Spinner, cx, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { formatShortMoment } from '@/components/exam/exam-dates'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { formatToday, greeting } from '@/features/live-exam/student-exam-view'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { monitorPath } from '@/features/live-monitor/live-sessions-data'
import {
  dashboardSummary,
  draftPath,
  DRAFTS_PATH,
  filterUpcoming,
  hasNoExams,
  upcomingCounts,
  type UpcomingFilter,
  readTeacherDashboard,
  typeLabel,
  type TeacherDashboardData,
} from './teacher-dashboard-data'
import { RecentActivityPanel } from './RecentActivityPanel'
import { ScrollFade } from './ScrollFade'
import { SAMPLE_AWAITING_REVIEW, alertNote, sampleAlertsFor, type SampleAlert } from './teacher-dashboard-samples'

type Load =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; data: TeacherDashboardData }
  | { key: string; status: 'error'; inaccessible: boolean }

// On wide screens the page fills the window (minus the top bar, page padding and footer) and the panels scroll.
const FIT_SCREEN = 'w-full min-w-0 xl:flex xl:h-[calc(100dvh-11.375rem)] xl:min-h-[480px] xl:flex-col'
const PANEL = 'flex min-h-0 flex-col'
const PANEL_BODY = 'flex max-h-96 min-h-0 flex-1 flex-col xl:max-h-none'

/** /teacher: the teacher's open and upcoming exams and their drafts (design TeacherDashboard). */
export function TeacherDashboard() {
  const organization = useCurrentOrganization()
  const { state } = useSession()
  const user = state.status === 'signed-in' ? state.session.user : null
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([getAuthenticationGeneration().id, organization?.id, user?.id, attempt])
  const [load, setLoad] = useState<Load>({ key: '', status: 'loading' })

  useEffect(() => {
    if (!organization || !user) return
    const controller = new AbortController()
    readTeacherDashboard(organization.id, user.id, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setLoad({ key, status: 'ready', data }) },
      (error: unknown) => {
        // A 401 is handled by the session: the page is replaced by the signed-out screen.
        if (controller.signal.aborted || (error instanceof ApiError && error.status === 401)) return
        const inaccessible = error instanceof ApiError && (error.status === 403 || error.status === 404)
        setLoad({ key, status: 'error', inaccessible })
      },
    )
    return () => controller.abort()
  }, [key])

  const visible: Load = load.key === key ? load : { key, status: 'loading' }
  const now = new Date()

  return (
    <div className={FIT_SCREEN}>
      <title>Dashboard · Evalune</title>
      <PageHeader
        eyebrow={formatToday(now)}
        title={greeting(user?.name ?? '', now)}
        description={visible.status === 'ready' ? dashboardSummary(visible.data.upcoming) : undefined}
        actions={<HeaderActions />}
      />
      {!organization ? <NoOrganization /> : <Content load={visible} onRetry={() => setAttempt((value) => value + 1)} />}
    </div>
  )
}

function HeaderActions() {
  return (
    <>
      <LinkButton to="/teacher/questions" icon="bank">Question bank</LinkButton>
      <LinkButton to="/teacher/exams/new" variant="primary" icon="plus">Create exam</LinkButton>
    </>
  )
}

function Content({ load, onRetry }: { load: Load; onRetry: () => void }) {
  if (load.status === 'loading') {
    return (
      <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 text-ever">
        <Spinner size={24} />
        <p className="text-[14px] text-muted">Loading your exams…</p>
      </div>
    )
  }
  if (load.status === 'error') {
    return (
      <StatusPage
        tone="error"
        icon={load.inaccessible ? 'lock' : 'wifi'}
        title={load.inaccessible ? 'Organization unavailable' : "Your exams didn't load"}
        body={load.inaccessible
          ? 'You may no longer have access to this organization. Try again or choose another one.'
          : 'Check your connection and try again.'}
        actions={<Button variant="primary" onClick={onRetry}>Retry</Button>}
      />
    )
  }
  if (hasNoExams(load.data)) return <FirstExam />
  return <Dashboard data={load.data} />
}

function Dashboard({ data }: { data: TeacherDashboardData }) {
  const alerts = sampleAlertsFor(upcomingCounts(data.upcoming).open)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <dl className="grid shrink-0 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <Counter label="Open and upcoming" icon="calendar" value={data.upcoming.length} to="/teacher/exams" />
        <Counter label="Drafts" icon="edit" value={data.draftCount} to={DRAFTS_PATH} />
        <Counter label="Awaiting review" icon="grading" value={SAMPLE_AWAITING_REVIEW.count} note={SAMPLE_AWAITING_REVIEW.note} tone="warning" sample />
        <Counter label="Live alerts" icon="shield" value={alerts.length} note={alertNote(alerts)} tone="error" sample />
      </dl>
      <div className="mt-6 grid min-h-0 flex-1 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] xl:grid-rows-[minmax(0,3fr)_minmax(0,2fr)]">
        <UpcomingPanel exams={data.upcoming} />
        <LiveAlertsPanel alerts={alerts} />
        <DraftsPanel drafts={data.drafts} total={data.draftCount} />
        <RecentActivityPanel className={PANEL} bodyClassName={PANEL_BODY} />
      </div>
    </div>
  )
}

const NOTE_TONES = { warning: 'text-signal-ink', error: 'text-oxide' }

function Counter({ label, icon, value, note, tone = 'warning', sample = false, to }: {
  label: string
  icon: IconName
  value: number
  note?: string
  tone?: keyof typeof NOTE_TONES
  sample?: boolean
  to?: string
}) {
  return (
    <div className={cx('relative bg-surface px-5 py-4', to && 'transition-colors hover:bg-surface-2')}>
      <dt className="flex h-6 items-center gap-1.5 text-meta text-muted">
        <Icon name={icon} size={14} />
        {to ? <Link to={to} className="after:absolute after:inset-0 hover:text-ink">{label}</Link> : label}
        {sample && <span className="ml-auto"><SampleChip /></span>}
        {to && <Icon name="chevronR" size={14} className="ml-auto" />}
      </dt>
      <dd className="mt-1 font-mono text-[26px] leading-8 font-medium text-ink tnum">{value}</dd>
      {note && <dd className={cx('text-meta', NOTE_TONES[tone])}>{note}</dd>}
    </div>
  )
}

function SampleChip() {
  return <Chip>Sample data</Chip>
}

function AllExamsLink() {
  return <LinkButton size="sm" variant="tertiary" to="/teacher/exams">All exams</LinkButton>
}

function UpcomingPanel({ exams }: { exams: TeacherExamListItem[] }) {
  const [filter, setFilter] = useState<UpcomingFilter>('all')
  const counts = upcomingCounts(exams)
  const options = [
    { value: 'all', label: `All ${counts.all}` },
    { value: 'open', label: `Open ${counts.open}` },
    { value: 'published', label: `Published ${counts.published}` },
  ] as const
  const shown = filterUpcoming(exams, filter)
  const actions = (
    <span className="flex flex-wrap items-center gap-2">
      <Segmented label="Show exams" options={options} value={filter} onChange={setFilter} />
      <AllExamsLink />
    </span>
  )
  return (
    <Panel title="Open and upcoming" padded={false} actions={actions} className={PANEL} bodyClassName={PANEL_BODY}>
      <ScrollFade key={filter} className="flex-1">
        {shown.length === 0
          ? <p className="px-5 py-8 text-center text-[14px] text-muted">{filter === 'open' ? 'No exam is open now.' : 'No open or published exams.'}</p>
          : <ul className="divide-y divide-line">{shown.map((exam) => <UpcomingRow key={exam.id} exam={exam} />)}</ul>}
      </ScrollFade>
    </Panel>
  )
}

function UpcomingRow({ exam }: { exam: TeacherExamListItem }) {
  const start = exam.windowStartsAt ? formatShortMoment(exam.windowStartsAt) : 'Not scheduled'
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-4 px-5 py-4 transition-colors hover:bg-surface-2 sm:grid-cols-[1fr_auto_auto]">
      <div className="min-w-0">
        <Link to={examOverviewPath(exam.id)} className="wrap-anywhere text-[15px] font-semibold hover:underline">{exam.title}</Link>
        <p className="text-meta text-muted">{start} · {typeLabel(exam)}</p>
      </div>
      <div className="hidden sm:block"><ExamStatusChip status={exam.status} /></div>
      <UpcomingAction exam={exam} />
    </li>
  )
}

function UpcomingAction({ exam }: { exam: TeacherExamListItem }) {
  if (exam.status === 'open') {
    return (
      <LinkButton size="sm" variant="primary" icon="live" to={monitorPath(exam.id)}>
        Monitor<span className="sr-only"> {exam.title}</span>
      </LinkButton>
    )
  }
  return (
    <LinkButton size="sm" to={`${examOverviewPath(exam.id)}/invitations`}>
      Invitations<span className="sr-only"> for {exam.title}</span>
    </LinkButton>
  )
}

function LiveAlertsPanel({ alerts }: { alerts: SampleAlert[] }) {
  return (
    <Panel title="Live alerts" padded={false} actions={<SampleChip />} className={PANEL} bodyClassName={PANEL_BODY}>
      <ScrollFade className="flex-1">
        {alerts.length === 0
          ? <p className="px-5 py-8 text-center text-[14px] text-muted">No live alerts. Alerts appear here while an exam is open.</p>
          : <ul className="divide-y divide-line">{alerts.map((alert) => <AlertRow key={alert.student} alert={alert} />)}</ul>}
      </ScrollFade>
    </Panel>
  )
}

// Sample rows: they open Live sessions until real alerts link to their exam's monitor.
function AlertRow({ alert }: { alert: SampleAlert }) {
  const isError = alert.severity === 'error'
  return (
    <li>
      <Link to="/teacher/live" className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2">
        <Icon name={isError ? 'lock' : 'alert'} className={isError ? 'shrink-0 text-oxide' : 'shrink-0 text-signal-ink'} />
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium">{alert.student}</span>
          <span className="block text-meta text-muted"><span className="font-mono">{alert.event}</span> · {alert.detail}</span>
        </span>
        <Icon name="chevronR" size={14} className="shrink-0 text-muted" />
      </Link>
    </li>
  )
}

function DraftsPanel({ drafts, total }: { drafts: TeacherExamListItem[]; total: number }) {
  const sub = drafts.length < total ? `Newest ${drafts.length} of ${total}` : undefined
  const allDrafts = <LinkButton size="sm" variant="tertiary" to={DRAFTS_PATH}>All drafts</LinkButton>
  return (
    <Panel title="Drafts" sub={sub} padded={false} actions={allDrafts} className={PANEL} bodyClassName={PANEL_BODY}>
      <ScrollFade className="flex-1">
        {drafts.length === 0
          ? <p className="px-5 py-8 text-center text-[14px] text-muted">No drafts.</p>
          : <ul className="divide-y divide-line">{drafts.map((draft) => <DraftRow key={draft.id} draft={draft} />)}</ul>}
      </ScrollFade>
    </Panel>
  )
}

function DraftRow({ draft }: { draft: TeacherExamListItem }) {
  const questions = `${draft.questionCount} ${draft.questionCount === 1 ? 'question' : 'questions'}`
  return (
    <li className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2">
      <span className="min-w-0 flex-1 wrap-anywhere text-[14px] font-medium">{draft.title}</span>
      <span className="shrink-0 text-meta text-muted tnum">{questions}</span>
      <LinkButton size="sm" to={draftPath(draft)}>
        Continue<span className="sr-only"> {draft.title}</span>
      </LinkButton>
    </li>
  )
}

function FirstExam() {
  return (
    <Panel>
      <EmptyState
        title="Create your first exam"
        body="Import a DOCX or CSV you already use, or write questions here. Nothing is visible to students until you publish."
        action={<LinkButton variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton>}
      />
    </Panel>
  )
}

function NoOrganization() {
  return (
    <Panel>
      <EmptyState
        title="Choose an organization"
        body="Exams are kept in an organization. Create one or join an existing organization to get started."
        action={<LinkButton variant="primary" to="/teacher/onboarding">Set up an organization</LinkButton>}
      />
    </Panel>
  )
}
