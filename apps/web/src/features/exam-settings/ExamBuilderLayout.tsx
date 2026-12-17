import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { CreateDraftExamResponse } from '@evalune/contracts'
import { Button, Icon, Notice, PageHeader, Spinner, cx } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { ApiError } from '@/lib/api'
import type { ExamHydrationFailure, ExamHydrationState } from './exam-hydration'
import { examBuilderSteps, examStepPath, isExamStepVisible, type ExamEditorStep } from './exam-builder-steps'

export function ExamBuilderLayout({ examId, step = 'basics', saved, newExamType, title, dirty, draftAction, showSavedStatus, children }: {
  examId?: string
  step?: ExamEditorStep
  saved: CreateDraftExamResponse | null
  newExamType?: CreateDraftExamResponse['type']
  title: string
  dirty: boolean
  draftAction?: ReactNode
  showSavedStatus?: boolean
  children: ReactNode
}) {
  return (
    <div className="mx-auto max-w-7xl wrap-anywhere">
      <PageHeader
        title={title}
        breadcrumb={(
          <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
            <ol className="flex items-center gap-1.5">
              <li><Link to="/teacher/exams" className="hover:text-ink">Exams</Link></li>
              <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
              <li aria-current="page" className="text-ink-2">{examId ? examBuilderSteps.find(({ id }) => id === step)?.label : 'New exam'}</li>
            </ol>
          </nav>
        )}
        description={(saved || (draftAction && dirty)) && (
          <span className="inline-flex flex-wrap items-center gap-2">
            {saved && <ExamStatusChip status={saved.status} />}
            {dirty ? <span>Unsaved changes</span> : showSavedStatus && <span>All changes saved</span>}
          </span>
        )}
        actions={<><LinkButton to="/teacher/exams" variant="tertiary">Exit</LinkButton>{draftAction}</>}
      />
      <div className="grid min-w-0 gap-6 xl:grid-cols-[13.75rem_minmax(0,1fr)] xl:gap-8">
        <ExamBuilderSteps examId={examId} step={step} examType={saved?.type ?? newExamType} />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  )
}

function ExamBuilderSteps({ examId, step, examType }: { examId?: string; step: ExamEditorStep; examType?: CreateDraftExamResponse['type'] }) {
  const visibleSteps = examBuilderSteps.filter(({ id }) => isExamStepVisible(id, examType))

  return (
    <nav aria-label="Exam Builder steps" className="self-start xl:sticky xl:top-6">
      <ol className="grid grid-cols-2 gap-1 lg:grid-cols-3 xl:grid-cols-1">
        {visibleSteps.map((entry, index) => {
          const { id, label } = entry
          const current = id === step
          const to = examId && 'implemented' in entry ? examStepPath(examId, entry.id) : undefined
          const ariaCurrent = current ? 'step' : undefined
          const className = cx('flex min-h-10 items-center gap-3 rounded-r-md border-l-2 px-3 text-sm',
            current ? 'border-ever font-semibold text-ink' : 'border-transparent',
            to && 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ever',
            !current && (to ? 'text-ever hover:bg-ever-50' : 'cursor-not-allowed text-muted'))
          const content = (
            <>
              <span aria-hidden="true" className={cx('grid size-6 shrink-0 place-items-center rounded-full border font-mono text-meta',
                current ? 'border-ever bg-ever text-on-ever' : 'border-line-strong')}>{index + 1}</span>
              {label}
            </>
          )

          return (
            <li key={id} className="min-w-0">
              {to ? (
                <Link to={to} aria-current={ariaCurrent} className={className}>{content}</Link>
              ) : (
                <span aria-current={ariaCurrent} aria-disabled={!current || undefined} className={className}>
                  {content}
                  {!current && <span className="sr-only"> (unavailable)</span>}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export function hydrationAccessLost(failure: ExamHydrationFailure | null) {
  return failure?.kind === 'access' || failure?.kind === 'unavailable' ||
    (failure?.kind === 'api' && failure.error instanceof ApiError && failure.error.status === 422)
}

export function ExamHydrationFeedback({ state, retry, hasSaved }: {
  state: ExamHydrationState
  retry: () => void
  hasSaved: boolean
}) {
  if (state.status === 'loading') {
    return <div role="status" className="flex items-center gap-2 text-body text-muted"><Spinner /> Loading draft</div>
  }
  if (state.status !== 'error') return null
  return (
    <Notice tone="error" title={hydrationAccessLost(state.failure) ? 'Draft unavailable' : 'Could not load the draft'}
      action={<Button onClick={retry}>Retry loading</Button>}>
      {hydrationMessage(state.failure)}
      {hasSaved && <p className="mt-1">The editor is showing its last known values and any local edits. Retry to check the saved draft.</p>}
    </Notice>
  )
}

function hydrationMessage(failure: ExamHydrationFailure): string {
  switch (failure.kind) {
    case 'unavailable':
      return 'This exam is missing or is no longer an accessible draft.'
    case 'access':
      return 'You do not have access to this draft.'
    case 'identity':
    case 'malformed':
      return 'The server returned invalid draft data.'
    case 'mismatch':
      return 'The saved settings and question selection have different versions. Retry to load them together.'
    case 'api':
      return failure.error instanceof ApiError
        ? failure.error.message
        : 'The settings and question selection could not be loaded.'
  }
}
