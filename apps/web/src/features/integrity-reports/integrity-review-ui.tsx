import { Fragment } from 'react'
import { Link } from 'react-router'
import type { IntegritySeverity, PageMeta } from '@evalune/contracts'
import { Button, Chip, Icon, type ChipTone } from '@evalune/ui'
import { examOverviewPath, integrityReviewPath } from '@/components/exam/exam-tabs'

export function examIntegrityPath(examId: string) {
  return `${examOverviewPath(examId)}/integrity`
}

export function attemptIntegrityReportPath(examId: string, attemptId: string) {
  return `${examIntegrityPath(examId)}/${encodeURIComponent(attemptId)}`
}

export function formatIntegrityLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ')
}

const severityTone: Record<IntegritySeverity, ChipTone> = { high: 'error', medium: 'warning', low: 'info', info: 'info' }

export function IntegritySeverityChip({ severity }: { severity: IntegritySeverity }) {
  return <Chip tone={severityTone[severity]} icon={severity === 'high' ? 'alert' : 'info'}>{formatIntegrityLabel(severity)}</Chip>
}

/** An event or case type such as SIMILAR_ANSWERS, shown as "Similar answers". */
export function IntegrityEventChip({ type }: { type: string }) {
  return <Chip tone="neutral">{formatIntegrityLabel(type.toLowerCase())}</Chip>
}

export function IntegrityPagination({ meta, onPage, label = 'Integrity results pages' }: {
  meta: Pick<PageMeta, 'page' | 'pageCount'>
  onPage: (page: number) => void
  label?: string
}) {
  const { page, pageCount } = meta
  const lastPage = Math.max(pageCount, 1)
  if (lastPage === 1 && page <= 1) return null
  return (
    <nav aria-label={label} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-meta text-muted">
      <p aria-live="polite">Page {page} of {lastPage}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" aria-label="Previous page" disabled={page <= 1}
          onClick={() => onPage(Math.min(page - 1, lastPage))}>
          <Icon name="chevronL" size={15} />
        </Button>
        <Button size="sm" variant="secondary" aria-label="Next page" disabled={page >= lastPage} onClick={() => onPage(page + 1)}>
          <Icon name="chevronR" size={15} />
        </Button>
      </div>
    </nav>
  )
}

export function IntegrityBreadcrumb({ exam, student, currentPage }: {
  exam?: { id: string; title: string }
  student?: string
  currentPage?: string
}) {
  const links = [{ title: 'Exams', to: '/teacher/exams' }]
  if (exam || currentPage) links.push({ title: 'Integrity review', to: integrityReviewPath })
  if (exam && student) links.push({ title: exam.title, to: examIntegrityPath(exam.id) })
  const current = student ?? exam?.title ?? currentPage ?? 'Integrity review'

  return (
    <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {links.map(({ title, to }) => (
          <Fragment key={to}>
            <li><Link to={to} className="hover:text-ink">{title}</Link></li>
            <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
          </Fragment>
        ))}
        <li className="break-words text-ink-2" aria-current="page">{current}</li>
      </ol>
    </nav>
  )
}
