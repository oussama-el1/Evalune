import { useEffect, useState } from 'react'
import { Chip, EmptyState, PageHeader, Panel } from '@evalune/ui'
import type { AnalyticsExamSummary, AnalyticsIndexFilters } from '@evalune/contracts'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { ApiError } from '@/lib/api'
import { getAnalyticsExams } from '../analytics-api'
import { formatDay, formatPercent } from '../analytics-format'
import { AnalyticsFiltersBar } from '../components/AnalyticsFiltersBar'
import { useUrlFilters } from '../useUrlFilters'
import '../styles/analytics.css'

/** TeacherAnalyticsIndex: my closed, in review and published exams, newest first (US-40). */
export function AnalyticsIndexPage() {
    const [filters, setFilters] = useUrlFilters<AnalyticsIndexFilters>()
    const [exams, setExams] = useState<AnalyticsExamSummary[] | null>(null)
    const [error, setError] = useState<unknown>(null)
    const organizationId = useCurrentOrganization()?.id

    useEffect(() => {
        if (!organizationId) return
        let cancelled = false
        setExams(null)
        getAnalyticsExams(organizationId, filters).then(
            (rows) => { if (!cancelled) { setExams(rows); setError(null) } },
            (cause: unknown) => {
                if (!cancelled) setError(cause)
            },
        )
        return () => { cancelled = true }
    }, [filters, organizationId])

    const filtered = Boolean(filters.group || filters.from || filters.to)
    const filterErrors = error instanceof ApiError && error.status === 422 ? error.fieldErrors : undefined

    return (
        <>
            <PageHeader
                eyebrow="Review"
                title="Analytics"
                description="Choose an exam to see its statistics and export the results."
            />

            <AnalyticsFiltersBar variant="index" value={filters} onChange={setFilters} errors={filterErrors} />

            <Panel padded={false}>
                {error !== null && !filterErrors ? (
                    <p className="analytics-empty" role="alert">Could not load the analytics. Try refreshing the page.</p>
                ) : exams === null ? (
                    <p className="analytics-empty">{filterErrors ? 'Fix the filters above.' : 'Loading analytics...'}</p>
                ) : exams.length > 0 ? (
                    <ul className="analytics-exam-list">
                        {exams.map((exam) => (
                            <li key={exam.id} className="analytics-exam-list__item">
                                <div className="analytics-exam-list__information">
                                    <p className="analytics-exam-list__title">{exam.title}</p>
                                    <p className="analytics-exam-list__details">
                                        {[exam.group, formatDay(exam.windowStartsAt), `${exam.submittedCount}/${exam.studentCount} submitted`,
                                            `Average ${formatPercent(exam.averagePercent)}`, `Pass rate ${formatPercent(exam.passRate)}`].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                {exam.provisional && <Chip tone="neutral">Provisional</Chip>}
                                <ExamStatusChip status={exam.status} />
                                <LinkButton size="sm" to={`/teacher/exams/${exam.id}/analytics`}>Analytics</LinkButton>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="analytics-exam-list__empty">
                        <EmptyState
                            title={filtered ? 'No exam matches these filters' : 'No analytics available'}
                            body={filtered ? 'Change or clear the filters.' : 'Exams appear here once they are closed.'}
                        />
                    </div>
                )}
            </Panel>
        </>
    )
}
