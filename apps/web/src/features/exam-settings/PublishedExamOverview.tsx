import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ExamStatus, PublishedExamOverviewResponse } from '@evalune/contracts'
import { cx, Icon, Panel, type IconName } from '@evalune/ui'
import { formatMoment, nominalExamEnding } from '@/components/exam/exam-dates'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { OpenMonitorButton } from '@/features/live-monitor/OpenMonitorButton'
import { isMonitorableStatus } from '@/features/live-monitor/api'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { getIntegrityPolicy } from './api'
import { questionTypeLabels } from './exam-question-selection'
import {
  formatLateJoin, formatMinutes, formatPoints, formatResults, formatSecurity, overviewDate,
} from './exam-overview-format'

type Exam = PublishedExamOverviewResponse

/** The Overview tab of a published exam: stat tiles, the frozen questions, progress and settings. */
export function PublishedExamOverview({ exam }: { exam: Exam }) {
  const grid = useFitToWindow<HTMLDivElement>({ minHeight: 420 })
  return (
    <div className="w-full min-w-0">
      <ExamHeader exam={exam} active="overview" actions={isMonitorableStatus(exam.status)
        ? <OpenMonitorButton examId={exam.id} organizationId={exam.organizationId} />
        : undefined} />
      <OverviewStats exam={exam} />
      {/* Wide screens: the page fits the window; the questions list and the right column scroll on their own. */}
      <div ref={grid} className="mt-6 grid items-start gap-6 lg:grid-cols-[1fr_340px] xl:grid-rows-[minmax(0,1fr)]">
        <QuestionsPanel exam={exam} />
        <div className="space-y-6 xl:-mr-4 xl:max-h-full xl:min-h-0 xl:overflow-y-auto xl:pr-4">
          <ProgressPanel exam={exam} />
          <SettingsPanel exam={exam} />
        </div>
      </div>
    </div>
  )
}

function OverviewStats({ exam }: { exam: Exam }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line lg:grid-cols-4">
      <StatTile label="Invited" icon="invite" value={exam.invitedCount} />
      <StatTile label="Submitted" icon="check" value={`${exam.submittedCount}/${exam.invitedCount}`} />
      <StatTile label="Questions" icon="bank" value={exam.questionCount} />
      <StatTile label="Points" icon="target" value={formatPoints(exam.totalPoints)} />
    </dl>
  )
}

function StatTile({ label, icon, value }: { label: string; icon: IconName; value: string | number }) {
  return (
    <div className="bg-surface px-5 py-4">
      <dt className="flex items-center gap-1.5 text-meta text-muted"><Icon name={icon} size={14} />{label}</dt>
      <dd className="mt-1 font-mono text-[26px] leading-8 font-medium text-ink tnum">{value}</dd>
    </div>
  )
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

function questionsSubtitle(exam: Exam): string {
  const summary = `${plural(exam.questionCount, 'question')} · ${formatPoints(exam.totalPoints)} ${exam.totalPoints === 1 ? 'point' : 'points'}`
  if (exam.drawCount === null) return summary
  return `${summary} · ${exam.drawCount} drawn per attempt`
}

function QuestionsPanel({ exam }: { exam: Exam }) {
  return (
    <Panel
      title="Questions"
      sub={questionsSubtitle(exam)}
      padded={false}
      className="xl:flex xl:max-h-full xl:min-h-0 xl:flex-col xl:[&>div:first-child]:shrink-0"
      bodyClassName="xl:min-h-0 xl:flex-1 xl:overflow-y-auto"
    >
      <ol className="divide-y divide-line">
        {exam.questions.map((question, index) => (
          <li key={question.position} className="flex items-start gap-3 px-5 py-3">
            <span className="w-5 pt-0.5 font-mono text-meta text-muted">{index + 1}</span>
            <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap text-[14px]">{question.text}</span>
            <span className="whitespace-nowrap text-meta text-muted">
              {questionTypeLabels[question.type]} · {formatPoints(question.points)} pt
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

const GRADED_STATUSES: ExamStatus[] = ['in_review', 'results_published']

interface ProgressStep {
  label: string
  done: boolean
  to?: string
}

function progressSteps(exam: Exam): ProgressStep[] {
  return [
    { label: 'Questions saved', done: exam.questionCount > 0 },
    { label: 'Schedule set', done: exam.windowStartsAt !== null && exam.windowEndsAt !== null },
    { label: 'Students invited', done: exam.invitedCount > 0, to: `${examOverviewPath(exam.id)}/invitations` },
    { label: 'Published', done: true },
    { label: 'Attempts graded', done: GRADED_STATUSES.includes(exam.status) },
    { label: 'Results published', done: exam.status === 'results_published' },
  ]
}

function ProgressPanel({ exam }: { exam: Exam }) {
  return (
    <Panel title="Progress">
      <ol className="space-y-3">
        {progressSteps(exam).map((step) => <ProgressItem key={step.label} step={step} />)}
      </ol>
    </Panel>
  )
}

function ProgressItem({ step }: { step: ProgressStep }) {
  const content = (
    <>
      <span className={cx(
        'flex size-6 shrink-0 items-center justify-center rounded-full border',
        step.done ? 'border-leaf bg-leaf text-white' : 'border-line-strong text-muted',
      )}>
        {step.done ? <Icon name="check" size={13} /> : <span className="size-1.5 rounded-full bg-current" />}
      </span>
      <span className={step.done ? undefined : 'text-muted'}>{step.label}</span>
      <span className="sr-only">{step.done ? 'done' : 'not done'}</span>
    </>
  )
  const look = 'flex items-center gap-3 text-[14px]'
  return (
    <li>
      {step.to
        ? <Link to={step.to} className={cx(look, 'hover:text-ever')}>{content}</Link>
        : <div className={look}>{content}</div>}
    </li>
  )
}

function SettingsPanel({ exam }: { exam: Exam }) {
  const security = useSecuritySummary(exam.id)
  const nominalEnd = exam.type === 'on_site' ? nominalExamEnding(exam.windowStartsAt, exam.durationMinutes) : null
  return (
    <Panel title="Settings">
      <dl className="space-y-2 text-[14px]">
        {exam.type === 'on_site' && <>
          {exam.windowStartsAt && <Setting label="Scheduled opening">{formatMoment(exam.windowStartsAt)}</Setting>}
          {exam.windowEndsAt && <Setting label="Entry closes">{formatMoment(exam.windowEndsAt)}</Setting>}
          {nominalEnd && <Setting label="Scheduled ending">{formatMoment(nominalEnd)}</Setting>}
        </>}
        <Setting label={exam.type === 'remote' ? 'Duration from Start' : 'Scheduled duration'}>{formatMinutes(exam.durationMinutes)}</Setting>
        {exam.type === 'on_site' && <Setting label="Late joining">{formatLateJoin(exam.lateJoinMinutes)}</Setting>}
        <Setting label="Security">{security}</Setting>
        <Setting label="Question order">{exam.shuffleQuestions ? 'Shuffled' : 'Fixed'}</Setting>
        <Setting label="Option order">{exam.shuffleOptions ? 'Shuffled' : 'Fixed'}</Setting>
        <Setting label="Results">{formatResults(exam.resultsVisibility)}</Setting>
        <Setting label="Group">{exam.group ?? 'None'}</Setting>
        <Setting label="Published">
          <time dateTime={exam.publishedAt}>{overviewDate.format(new Date(exam.publishedAt))}</time>
        </Setting>
      </dl>
    </Panel>
  )
}

function Setting({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="wrap-anywhere text-right font-medium">{children}</dd>
    </div>
  )
}

function useSecuritySummary(examId: string): string {
  const [summary, setSummary] = useState('Loading…')
  useEffect(() => {
    const request = new AbortController()
    getIntegrityPolicy(examId, request.signal).then(
      (policy) => { if (!request.signal.aborted) setSummary(formatSecurity(policy)) },
      () => { if (!request.signal.aborted) setSummary('Unavailable') },
    )
    return () => request.abort()
  }, [examId])
  return summary
}
