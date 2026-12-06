import { useEffect, useState, type ReactNode } from 'react'
import { Button, Notice, Panel, Spinner } from '@evalune/ui'
import { nominalExamEnding } from '@/components/exam/exam-dates'
import { LinkButton } from '@/components/LinkButton'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { getIntegrityPolicy } from './api'
import { ExamBuilderLayout, ExamHydrationFeedback } from './ExamBuilderLayout'
import { ExamPublishAction } from './ExamPublishAction'
import { examStepPath, isExamStepVisible, type ExamEditorStep } from './exam-builder-steps'
import type { ExamDraftSnapshot, PersistedExamEditor } from './exam-hydration'
import { questionTypeLabels, useSelectionQuestionDetails } from './exam-question-selection'
import { useLocationRule } from './use-location-rule'

type SecurityPolicy = Awaited<ReturnType<typeof getIntegrityPolicy>>
type PolicyRead = { status: 'loading' | 'error' } | { status: 'ready'; policy: SecurityPolicy }

const securityLabels = { standard: 'Standard', strict: 'Strict', maximum: 'Maximum' }
const violationLabels = { warn_only: 'Warn only', lock_after: 'Lock after threshold', auto_submit_after: 'Auto-submit after threshold' }
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
})

function reviewDate(value: string | null) {
  return value === null ? 'Not set' : <time dateTime={value}>{dateFormat.format(new Date(value))} UTC</time>
}

export function ExamReviewPage({ examId, hydration }: { examId: string; hydration: PersistedExamEditor }) {
  const { state } = useSession()
  const authentication = getAuthenticationGeneration()
  const snapshot = hydration.state.status === 'ready' ? hydration.state.snapshot : null
  const canPublish = snapshot && !authentication.ended && state.status === 'signed-in' &&
    state.session.user.role === 'teacher' &&
    state.session.organizations.some(({ id }) => id === snapshot.exam.organizationId)
  return (
    <ExamBuilderLayout examId={examId} step="review" saved={snapshot?.exam ?? null} title="Draft review" dirty={false}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={false} />
        {snapshot && (
          <>
            <ReviewSummary snapshot={snapshot} />
            {canPublish ? (
              <ExamPublishAction key={`${snapshot.exam.id}:${state.session.user.id}:${authentication.id}`}
                examId={snapshot.exam.id} organizationId={snapshot.exam.organizationId} reload={hydration.retry} />
            ) : <Notice tone="warning" title="Publication unavailable">You need access to this exam’s organization to publish it.</Notice>}
          </>
        )}
        <div className="border-t border-line pt-5">
          <LinkButton to={examStepPath(examId, 'results')} icon="chevronL">Back</LinkButton>
        </div>
      </div>
    </ExamBuilderLayout>
  )
}

function ReviewSummary({ snapshot: { exam, questionIds } }: { snapshot: ExamDraftSnapshot }) {
  const { state } = useSession()
  const organizationName = state.status === 'signed-in'
    ? state.session.organizations.find(({ id }) => id === exam.organizationId)?.name
    : undefined
  const metadata = useSelectionQuestionDetails(questionIds, exam.organizationId)
  const [policyRead, setPolicyRead] = useState<PolicyRead>({ status: 'loading' })
  const [policyAttempt, setPolicyAttempt] = useState(0)
  const examId = exam.id

  useEffect(() => {
    const controller = new AbortController()
    const authentication = getAuthenticationGeneration()
    const isCurrent = () => !controller.signal.aborted && authentication === getAuthenticationGeneration()
    queueMicrotask(() => {
      if (!isCurrent()) return
      void getIntegrityPolicy(examId, controller.signal).then(
        (policy) => { if (isCurrent()) setPolicyRead({ status: 'ready', policy }) },
        () => { if (isCurrent()) setPolicyRead({ status: 'error' }) },
      )
    })
    return () => controller.abort()
  }, [examId, policyAttempt])

  const rows = questionIds.map((id) => ({ id, details: metadata.details.get(id.toLowerCase()) }))
  const resolved = rows.flatMap(({ details }) => details?.status === 'available' ? [details.question] : [])
  const archived = resolved.filter((question) => question.archived).length
  const unavailable = rows.filter(({ details }) => details?.status === 'unavailable').length
  const loadingQuestions = resolved.length + unavailable < rows.length
  const onSite = exam.type === 'on_site'
  const showPoints = rows.length > 0 && resolved.length === rows.length && archived === 0 &&
    (exam.drawCount === null || exam.drawCount === rows.length)

  const checks: { kind: string; text: string; section: string; step: ExamEditorStep }[] = []
  if (!rows.length) checks.push({ kind: 'Missing configuration', text: 'No questions selected.', section: 'Add questions', step: 'source' })
  if (exam.windowStartsAt === null || exam.windowEndsAt === null || exam.durationMinutes === null) {
    checks.push({ kind: 'Missing configuration', text: 'Set the start window and attempt duration.', section: 'Schedule', step: 'schedule' })
  }
  if (archived) checks.push({ kind: 'Confirmed problem', text: 'The saved selection contains archived questions.', section: 'Add questions', step: 'source' })
  if (exam.drawCount !== null && exam.drawCount > rows.length) {
    checks.push({ kind: 'Confirmed problem', text: 'Questions per attempt exceeds the saved selection count.', section: 'Question delivery', step: 'delivery' })
  }
  if (unavailable) checks.push({ kind: 'Unavailable verification', text: 'Some selected question details could not be loaded.', section: 'Add questions', step: 'source' })
  if (policyRead.status === 'error') {
    checks.push({ kind: 'Unavailable verification', text: 'Security policy could not be loaded.', section: 'Security', step: 'security' })
  }

  return (
    <>
      {checks.length > 0 && (
        <Notice tone="warning" title="Draft checks">
          <ul className="list-disc space-y-1 pl-5">
            {checks.map(({ kind, text, section, step }) => (
              <li key={text}><strong>{kind}.</strong> {text}{' '}
                <LinkButton size="sm" variant="tertiary" to={examStepPath(examId, step)}>{section}</LinkButton>
              </li>
            ))}
          </ul>
        </Notice>
      )}
      <Panel title="Saved summary" padded={false}>
        <div className="divide-y divide-line">
          <ReviewSection title="Exam overview" edit={{ examId, step: 'basics' }}>
            <p className="font-semibold">{exam.title}</p>
            <p>{onSite ? 'On-site' : 'Remote'} · Draft · {organizationName ?? (
              <code className="break-all font-mono text-meta text-muted">{exam.organizationId}</code>
            )}</p>
            {exam.group && <p>Group: {exam.group}</p>}
            {exam.description && <p className="whitespace-pre-wrap">{exam.description}</p>}
          </ReviewSection>
          <ReviewSection title="Questions" edit={{ examId, step: 'source' }}>
            <p>{rows.length} saved {rows.length === 1 ? 'question' : 'questions'}</p>
            {loadingQuestions && <p role="status">Loading question details…</p>}
            {(unavailable > 0 || loadingQuestions) && rows.length > 0 && <p>Partial question type coverage.</p>}
            {archived > 0 && <p>Archived associations: {archived}</p>}
            {unavailable > 0 && <p>Unavailable associations: {unavailable}</p>}
            {showPoints && <p>Total points: {resolved.reduce((total, question) => total + Math.round(question.points * 100), 0) / 100}</p>}
            {rows.length > 0 && (
              <ol aria-label="Saved question order" className="list-decimal space-y-1 pl-5">
                {rows.map(({ id, details }, index) => (
                  <li key={`${id}:${index}`}>
                    {details?.status === 'available'
                      ? <>{details.question.text} · {questionTypeLabels[details.question.type]}{details.question.archived && ' · Archived'}</>
                      : <>{details ? 'Question details unavailable' : 'Loading question details'} <span className="font-mono text-meta">{id}</span></>}
                  </li>
                ))}
              </ol>
            )}
            {unavailable > 0 && <Button size="sm" variant="tertiary" onClick={() => metadata.retry()}>Retry question details</Button>}
          </ReviewSection>
          <ReviewSection title="Schedule" edit={{ examId, step: 'schedule' }}>
            <p>Start window opens: {reviewDate(exam.windowStartsAt)}</p>
            <p>Start window closes: {reviewDate(exam.windowEndsAt)}</p>
            <p>{onSite ? 'Scheduled duration' : 'Duration from Start'}: {exam.durationMinutes === null ? 'Not set' : `${exam.durationMinutes} minutes`}</p>
            {onSite && <p>Scheduled ending: {reviewDate(nominalExamEnding(exam.windowStartsAt, exam.durationMinutes))}</p>}
            {onSite && <p>Late joining: {exam.lateJoinMinutes ?? 15} minutes{exam.lateJoinMinutes === null && ' (server default)'}</p>}
          </ReviewSection>
          <ReviewSection title="Question delivery" edit={{ examId, step: 'delivery' }}>
            <p>Shuffle questions: {exam.shuffleQuestions ? 'On' : 'Off'}</p>
            <p>Shuffle options: {exam.shuffleOptions ? 'On' : 'Off'}</p>
            <p>Questions per attempt: {exam.drawCount ?? 'All selected questions'}</p>
          </ReviewSection>
          <ReviewSection title="Security" edit={{ examId, step: 'security' }}>
            {policyRead.status === 'loading' && <p role="status" className="flex items-center gap-2"><Spinner /> Loading security policy</p>}
            {policyRead.status === 'error' && (
              <div>
                <p role="alert">Security policy unavailable.</p>
                <Button size="sm" variant="tertiary" onClick={() => {
                  setPolicyRead({ status: 'loading' })
                  setPolicyAttempt((attempt) => attempt + 1)
                }}>Retry security policy</Button>
              </div>
            )}
            {policyRead.status === 'ready' && (
              <>
                <p>{policyRead.policy.id === undefined ? 'Server default' : 'Saved policy'}</p>
                <p>Security level: {securityLabels[policyRead.policy.securityLevel]}</p>
                <p>Violation rule: {violationLabels[policyRead.policy.violationRule]}</p>
                <p>Violation threshold: {policyRead.policy.violationThreshold ?? 'Not applicable'}</p>
              </>
            )}
          </ReviewSection>
          {isExamStepVisible('location', exam.type) && <ReviewLocation examId={examId} />}
          <ReviewSection title="Results visibility" edit={{ examId, step: 'results' }}>
            <p>{exam.resultsVisibility === 'score_only' ? 'Score only' : 'Score and per-question corrections'}</p>
            <p>This controls the detail students can see when results are made available.</p>
          </ReviewSection>
        </div>
      </Panel>
    </>
  )
}

function ReviewLocation({ examId }: { examId: string }) {
  const { read, retry } = useLocationRule(examId)
  return (
    <ReviewSection title="Location" edit={{ examId, step: 'location' }}>
      {read.status === 'loading' && <p role="status" className="flex items-center gap-2"><Spinner /> Loading Location rule</p>}
      {read.status === 'error' && (
        <>
          <p role="alert">Location information is unavailable.</p>
          <Button size="sm" variant="tertiary" onClick={retry}>Retry Location rule</Button>
        </>
      )}
      {read.status === 'ready' && (read.rule ? (
        <>
          {!read.rule.mapEnabled && !read.rule.networkEnabled && !read.rule.roomCodeEnabled && <p>Location verification is disabled.</p>}
          {read.rule.mapEnabled && <p>Map area: {read.rule.centerLat}, {read.rule.centerLng} · {read.rule.radiusM} m radius</p>}
          {read.rule.networkEnabled && <p>School network: {read.rule.ipRanges.join(', ')}</p>}
          {read.rule.roomCodeEnabled && <p>Room code enabled.</p>}
        </>
      ) : <p>Location verification is not configured.</p>)}
    </ReviewSection>
  )
}

function ReviewSection({ title, edit, children }: {
  title: string
  edit?: { examId: string; step: ExamEditorStep }
  children: ReactNode
}) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-5 py-4 md:grid-cols-[9rem_minmax(0,1fr)_auto]">
      <h3 className="font-medium text-ink">{title}</h3>
      <div className="col-span-2 row-start-2 min-w-0 space-y-1 wrap-anywhere text-body text-ink-2 md:col-span-1 md:row-auto">{children}</div>
      {edit && (
        <LinkButton to={examStepPath(edit.examId, edit.step)} variant="tertiary" size="sm">
          <span aria-hidden="true">Edit</span>
          <span className="sr-only">Edit {title === 'Questions' ? 'questions' : title}</span>
        </LinkButton>
      )}
    </section>
  )
}
