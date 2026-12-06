import { Fragment } from 'react'
import { Link } from 'react-router'
import type { IntegritySeverity } from '@evalune/contracts'
import { Chip, Icon, type ChipTone } from '@evalune/ui'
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
