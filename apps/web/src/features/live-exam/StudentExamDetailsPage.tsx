import { Link, useParams } from 'react-router'
import type { StudentExam } from '@evalune/contracts'
import { Button, Icon, Notice, PageHeader, Panel, Spinner, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { formatMoment, nominalExamEnding } from '@/components/exam/exam-dates'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { NotFoundPage } from '@/features/public/SystemPages'
import { LoadError } from './StudentDashboardPage'
import { useStudentExams } from './student-exams-api'
import { countOf, studentExamAction, typeLabel } from './student-exam-view'

const RULES: [IconName, string][] = [
  ['monitor', 'Check your teacher’s instructions for browser requirements and permitted materials.'],
  ['shield', 'Follow the instructions shown before you start and complete any required checks.'],
]

const ON_SITE_RULE: [IconName, string] = ['pin', 'Go to the exam venue and follow your teacher’s check-in instructions.']

/** One exam of mine (US-21): the rules, when it happens, and the way to its lobby. */
export function StudentExamDetailsPage() {
  const { examId = '' } = useParams()
  const { load, retry } = useStudentExams()

  if (load.kind === 'idle') return null
  if (load.kind === 'loading') {
    return (
      <div role="status" aria-label="Loading the exam" className="flex justify-center py-16 text-ever">
        <Spinner size={24} />
      </div>
    )
  }
  if (load.kind === 'error') return <LoadError onRetry={retry} />

  const exam = load.exams.find((candidate) => candidate.id === examId)
  if (!exam) return <NotFoundPage />
  return <ExamDetails exam={exam} />
}

function ExamDetails({ exam }: { exam: StudentExam }) {
  const cancelled = exam.status === 'cancelled'

  return (
    <>
      <title>{`${exam.title} · Evalune`}</title>
      <PageHeader
        breadcrumb={<Breadcrumb title={exam.title} />}
        title={exam.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ExamStatusChip status={exam.status} />
            <span className="text-meta text-muted">{exam.organizationName} · {exam.teacherName}</span>
          </span>
        }
      />
      {cancelled && <CancelledNotice exam={exam} />}
      {exam.myStatus === 'pending_approval' && !cancelled && (
        <div className="mb-6">
          <Notice title="Waiting for your teacher's approval">You can start once your teacher lets you in. You'll get a notification.</Notice>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <BeforeYouStart exam={exam} />
        <When exam={exam} />
      </div>
    </>
  )
}

function Breadcrumb({ title }: { title: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
      <ol className="flex min-w-0 items-center gap-1.5">
        <li><Link to="/student" className="hover:text-ink">Exams</Link></li>
        <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
        <li className="truncate text-ink-2" aria-current="page">{title}</li>
      </ol>
    </nav>
  )
}

function CancelledNotice({ exam }: { exam: StudentExam }) {
  return (
    <div className="mb-6">
      <Notice tone="error" title="This exam was cancelled">
        {exam.teacherName} cancelled this exam. {exam.cancelReason && `${exam.cancelReason} `}Nothing you need to do now.
      </Notice>
    </div>
  )
}

function BeforeYouStart({ exam }: { exam: StudentExam }) {
  const rules: [IconName, string][] = [
    ['clock', exam.type === 'remote'
      ? `You have ${countOf(exam.durationMinutes, 'minute')} from Start, plus any teacher-granted extra time.`
      : 'Late entry reduces your answering time. Teacher-granted extra time can extend your personal deadline.'],
    ...RULES,
    ...(exam.type === 'on_site' ? [ON_SITE_RULE] : []),
  ]

  return (
    <Panel title="General guidance before you start">
      <ul className="space-y-3 text-[14px]">
        {rules.map(([icon, text]) => (
          <li key={text} className="flex gap-3">
            <Icon name={icon} className="shrink-0 text-ever" />
            {text}
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function When({ exam }: { exam: StudentExam }) {
  const action = studentExamAction(exam)
  const nominalEnd = exam.type === 'on_site' ? nominalExamEnding(exam.windowStartsAt, exam.durationMinutes) : null

  return (
    <Panel title="When">
      <dl className="space-y-2 text-[14px]">
        <Fact label="Opens" value={formatMoment(exam.windowStartsAt)} />
        <Fact label="Entry closes" value={formatMoment(exam.windowEndsAt)} />
        {nominalEnd && <Fact label="Scheduled exam ending" value={formatMoment(nominalEnd)} />}
        {action.kind === 'recovery' && !action.completed && exam.myAttempt?.endsAt &&
          <Fact label="Your attempt deadline" value={formatMoment(exam.myAttempt.endsAt)} />}
        {exam.myStatus === 'joined' && exam.entryAvailability === 'before_lobby' &&
          <Fact label="Lobby opens" value={formatMoment(exam.lobbyOpensAt)} />}
        {action.kind === 'lobby' && <Fact label="Lobby" value="Available now" />}
        <Fact label="Type" value={typeLabel(exam)} />
        <Fact label="Duration" value={`${exam.durationMinutes} min`} mono />
        <Fact label="Questions" value={String(exam.questionCount)} mono />
      </dl>
      <div className="mt-5">
        {action.kind === 'recovery' && <p className="mb-2 text-meta text-muted">{action.statusLabel}</p>}
        {action.kind !== 'disabled' ? (
          <LinkButton variant="primary" className="w-full" to={action.to} state={{ examTitle: exam.title }}>{action.label}</LinkButton>
        ) : (
          <Button disabled className="w-full">{action.label}</Button>
        )}
      </div>
    </Panel>
  )
}

function Fact({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className={mono ? 'font-mono' : 'text-right'}>{value}</dd>
    </div>
  )
}
