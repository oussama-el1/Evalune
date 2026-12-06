import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { StudentExam } from '@evalune/contracts'
import { Button, Chip, Icon, Notice, PageHeader, Panel, Segmented, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { formatMoment, formatWindow, nominalExamEnding } from '@/components/exam/exam-dates'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { useSession } from '@/lib/session'
import { useStudentExams } from './student-exams-api'
import {
  countOf,
  dashboardSummary,
  detailsPath,
  examsInTab,
  formatToday,
  greeting,
  studentExamAction,
  nextExam,
  STUDENT_EXAM_TABS,
  tabFrom,
  typeLabel,
  type StudentExamTab,
  type StudentExamGroup,
} from './student-exam-view'

/** The student's home (US-21): the next exam, then every exam by tab. */
export function StudentDashboardPage({ inProgress = false }: { inProgress?: boolean }) {
  const { state } = useSession()
  const { load, retry } = useStudentExams()
  if (load.kind === 'idle') return null
  const name = state.status === 'signed-in' ? state.session.user.name : ''
  const now = new Date()

  return (
    <>
      <title>{inProgress ? 'In progress' : 'Dashboard'} · Evalune</title>
      <PageHeader
        eyebrow={inProgress ? undefined : formatToday(now)}
        title={inProgress ? 'In progress' : greeting(name, now)}
        description={inProgress ? 'The exam timer keeps running when you leave.' : load.kind === 'ready' ? dashboardSummary(load.exams) : undefined}
      />
      {load.kind === 'loading' && <Loading />}
      {load.kind === 'error' && <LoadError onRetry={retry} />}
      {load.kind === 'ready' && (inProgress ? (
        <Panel padded={false}><ExamList exams={load.exams} tab="in-progress" /></Panel>
      ) : <Dashboard exams={load.exams} />)}
    </>
  )
}

function Dashboard({ exams }: { exams: StudentExam[] }) {
  const [params, setParams] = useSearchParams()
  const tab = tabFrom(params.get('tab'))
  const next = nextExam(exams)

  function chooseTab(value: StudentExamTab) {
    setParams(value === 'upcoming' ? {} : { tab: value }, { replace: true })
  }

  const options = STUDENT_EXAM_TABS.map((option) => ({
    value: option.value,
    label: `${option.label} (${examsInTab(exams, option.value).length})`,
  }))

  return (
    <>
      {next && <NextExamBanner exam={next} />}
      <Panel padded={false}>
        <div className="border-b border-line p-4">
          <Segmented label="Exam lists" options={options} value={tab} onChange={chooseTab} />
        </div>
        <ExamList exams={exams} tab={tab} />
      </Panel>
    </>
  )
}

function NextExamBanner({ exam }: { exam: StudentExam }) {
  const entry = studentExamAction(exam)
  const nominalEnd = entry.kind !== 'recovery' && exam.type === 'on_site'
    ? nominalExamEnding(exam.windowStartsAt, exam.durationMinutes) : null
  const when = entry.kind === 'recovery'
    ? exam.myAttempt?.endsAt && `Time limit ${formatMoment(exam.myAttempt.endsAt)}`
    : exam.status === 'open' ? `Entry closes ${formatMoment(exam.windowEndsAt)}` : `Opens ${formatMoment(exam.windowStartsAt)}`

  return (
    <section aria-label="Next exam" className="mb-8 grid overflow-hidden rounded-xl border border-ever/30 bg-surface md:grid-cols-[1fr_auto]">
      <div className="p-6">
        <div className="flex items-center gap-2">
          {entry.kind === 'recovery' ? <Chip tone="info">{entry.statusLabel}</Chip> : <ExamStatusChip status={exam.status} />}
          <span className="text-meta text-muted">{when}</span>
        </div>
        <h2 className="mt-3 text-section font-semibold">{exam.title}</h2>
        <p className="text-[14px] text-muted">
          {exam.organizationName} · {exam.teacherName} · {countOf(exam.questionCount, 'question')} · {countOf(exam.durationMinutes, 'minute')}{exam.type === 'remote' ? ' from Start' : ' scheduled'} · {typeLabel(exam)}
        </p>
        {nominalEnd && <p className="mt-1 text-meta text-muted">
          Scheduled ending {formatMoment(nominalEnd)}. Starting late leaves less time.
        </p>}
      </div>
      <div className="flex flex-col justify-center gap-2 border-t border-line bg-ever-50 p-6 md:border-l md:border-t-0">
        {entry.kind !== 'disabled' ? (
          <LinkButton variant="primary" icon="play" to={entry.to} state={{ examTitle: exam.title }}>{entry.label}</LinkButton>
        ) : (
          <LinkButton to={detailsPath(exam)}>Details</LinkButton>
        )}
      </div>
    </section>
  )
}

function ExamList({ exams, tab }: { exams: StudentExam[]; tab: StudentExamGroup }) {
  const shown = examsInTab(exams, tab)
  if (tab === 'in-progress' && shown.length === 0) return <p className="p-10 text-center text-[14px] text-muted">No attempts in progress.</p>
  if (exams.length === 0) return <NoExams />
  if (shown.length === 0) return <p className="p-10 text-center text-[14px] text-muted">Nothing here for now.</p>

  return (
    <ul>
      {shown.map((exam) => (
        <ExamRow key={exam.id} exam={exam} action={rowAction(exam, tab)} />
      ))}
    </ul>
  )
}

function NoExams() {
  return (
    <div className="p-10 text-center">
      <p className="font-medium">No exams yet</p>
      <p className="mt-1 text-[14px] text-muted">When a teacher invites you, the exam appears here.</p>
    </div>
  )
}

function ExamRow({ exam, action }: { exam: StudentExam; action: ReactNode }) {
  const nominalEnd = exam.type === 'on_site' ? nominalExamEnding(exam.windowStartsAt, exam.durationMinutes) : null
  return (
    <li className="flex flex-col gap-3 border-t border-line px-5 py-4 first:border-t-0 sm:flex-row sm:items-center">
      <Link to={detailsPath(exam)} className="group min-w-0 flex-1">
        <p className="font-semibold group-hover:text-ever">{exam.title}</p>
        <p className="flex flex-wrap gap-x-3 text-meta text-muted">
          <span>{exam.organizationName}</span>
          <span className="flex items-center gap-1">
            <Icon name={exam.type === 'remote' ? 'wifi' : 'pin'} size={12} />
            {typeLabel(exam)}
          </span>
          <span>Entry: {formatWindow(exam.windowStartsAt, exam.windowEndsAt)}</span>
          <span className="font-mono">{exam.durationMinutes} min{exam.type === 'remote' ? ' from Start' : ' scheduled'}</span>
          {nominalEnd && <span>Scheduled ending {formatMoment(nominalEnd)}</span>}
        </p>
      </Link>
      <div className="flex items-center gap-3">{action}</div>
    </li>
  )
}

function rowAction(exam: StudentExam, tab: StudentExamGroup): ReactNode {
  const entry = studentExamAction(exam)
  if (entry.kind === 'recovery') return (
    <>
      <Chip tone="info">{entry.statusLabel}</Chip>
      <LinkButton size="sm" variant={entry.completed ? 'secondary' : 'primary'} to={entry.to}
        state={{ examTitle: exam.title }}>{entry.label}</LinkButton>
    </>
  )
  if (tab === 'awaiting') return <Chip tone="info" icon="clock">Awaiting results</Chip>
  if (tab === 'past') return <ExamStatusChip status={exam.status} />
  if (exam.myStatus === 'pending_approval') return <Chip tone="warning" icon="clock">Waiting for approval</Chip>
  if (exam.status === 'cancelled') return <ExamStatusChip status="cancelled" />
  if (entry.kind === 'lobby') return <LinkButton size="sm" variant="primary" to={entry.to}>{entry.label}</LinkButton>
  return <LinkButton size="sm" to={detailsPath(exam)}>Details</LinkButton>
}

function Loading() {
  return (
    <div role="status" aria-label="Loading your exams" className="flex justify-center py-16 text-ever">
      <Spinner size={24} />
    </div>
  )
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Notice tone="error" title="Your exams couldn't be loaded" action={<Button size="sm" onClick={onRetry}>Retry</Button>}>
      Check your connection and try again.
    </Notice>
  )
}
