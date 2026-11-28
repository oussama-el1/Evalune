import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { CreateDraftExamResponse } from '@evalune/contracts'
import { Icon, PageHeader } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'

const steps = [
  ['basics', 'Basics'],
  ['source', 'Add questions'],
  ['upload', 'Import upload'],
  ['preview', 'Import preview'],
  ['manual', 'Question editor'],
  ['schedule', 'Schedule'],
  ['delivery', 'Question delivery'],
  ['security', 'Security'],
  ['location', 'On-site location'],
  ['results', 'Results visibility'],
  ['review', 'Review and publish'],
] as const

export function examBasicsPath(examId: string) {
  return `/teacher/exams/${encodeURIComponent(examId)}/edit/basics`
}

export function ExamBuilderLayout({ examId, saved, title, dirty, children }: {
  examId?: string
  saved: CreateDraftExamResponse | null
  title: string
  dirty: boolean
  children: ReactNode
}) {
  return (
    <div className={examId ? 'mx-auto max-w-7xl wrap-anywhere' : 'mx-auto max-w-5xl wrap-anywhere'}>
      <PageHeader
        title={title}
        breadcrumb={(
          <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
            <ol className="flex items-center gap-1.5">
              <li><Link to="/teacher/exams" className="hover:text-ink">Exams</Link></li>
              <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
              <li aria-current="page" className="text-ink-2">{examId ? 'Basics' : 'New exam'}</li>
            </ol>
          </nav>
        )}
        description={saved && (
          <span className="inline-flex flex-wrap items-center gap-2">
            <ExamStatusChip status={saved.status} />
            {dirty && <span>Unsaved changes</span>}
          </span>
        )}
        actions={<LinkButton to="/teacher/exams" variant="tertiary">Exit</LinkButton>}
      />
      {examId ? (
        <div className="grid min-w-0 gap-6 xl:grid-cols-[13.75rem_minmax(0,1fr)] xl:gap-8">
          <ExamBuilderSteps examId={examId} showLocation={saved?.type === 'on_site'} />
          <div className="min-w-0">{children}</div>
        </div>
      ) : children}
    </div>
  )
}

function ExamBuilderSteps({ examId, showLocation }: { examId: string; showLocation: boolean }) {
  const visibleSteps = steps.filter(([id]) => id !== 'location' || showLocation)

  return (
    <nav aria-label="Exam Builder steps" className="self-start xl:sticky xl:top-6">
      <ol className="grid grid-cols-2 gap-1 lg:grid-cols-3 xl:grid-cols-1">
        {visibleSteps.map(([id, label], index) => (
          <li key={id} className="min-w-0">
            {id === 'basics' ? (
              <Link to={examBasicsPath(examId)} aria-current="step"
                className="flex min-h-10 items-center gap-3 rounded-r-md border-l-2 border-ever px-3 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ever">
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-ever font-mono text-meta text-white">{index + 1}</span>
                {label}
              </Link>
            ) : (
              <span aria-disabled="true" className="flex min-h-10 cursor-not-allowed items-center gap-3 border-l-2 border-transparent px-3 text-sm text-muted">
                <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full border border-line-strong font-mono text-meta">{index + 1}</span>
                {label}
                <span className="sr-only"> (unavailable)</span>
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
