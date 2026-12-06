import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Notice } from '@evalune/ui'
import type { ExamAnalyticsFilters, ExamAnalyticsResponse } from '@evalune/contracts'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { ApiError } from '@/lib/api'
import { ExportPanel } from '@/features/exports/components/ExportPanel'
import { getExamAnalytics } from '../analytics-api'
import { AnalyticsFiltersBar } from '../components/AnalyticsFiltersBar'
import { AnalyticsSummary } from '../components/AnalyticsSummary'
import { HardestQuestionsTable } from '../components/HardestQuestionsTable'
import { ScoreDistributionChart } from '../components/ScoreDistributionChart'
import { TrendChart } from '../components/TrendChart'
import { useUrlFilters } from '../useUrlFilters'
import '../styles/analytics.css'

function loadErrorMessage(cause: unknown): string {
    if (cause instanceof ApiError && cause.status === 404) return 'This exam was not found.'
    if (cause instanceof ApiError && cause.status === 409) return 'Statistics are available once the exam is closed.'
    return 'Could not load the statistics. Try refreshing the page.'
}

/** TeacherExamAnalytics (US-40): headline numbers, distribution, trend, hardest questions, export. */
export function ExamAnalyticsPage() {
    const { examId = '' } = useParams<{ examId: string }>()
    const [filters, setFilters] = useUrlFilters<ExamAnalyticsFilters>()
    const [analytics, setAnalytics] = useState<ExamAnalyticsResponse | null>(null)
    const [error, setError] = useState<unknown>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        let cancelled = false
        setLoading(true)
        getExamAnalytics(examId, filters).then(
            (body) => { if (!cancelled) { setAnalytics(body); setError(null) } },
            (cause: unknown) => { if (!cancelled) setError(cause) },
        ).finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [examId, filters])

    const filterErrors = error instanceof ApiError && error.status === 422 ? error.fieldErrors : undefined
    if (!analytics) {
        if (filterErrors) return <AnalyticsFiltersBar variant="exam" value={filters} onChange={setFilters} errors={filterErrors} />
        if (error) return <p className="analytics-empty" role="alert">{loadErrorMessage(error)}</p>
        return <p className="analytics-empty">Loading statistics...</p>
    }

    return (
        <>
            <ExamHeader exam={analytics.exam} active="analytics" />

            <AnalyticsFiltersBar variant="exam" value={filters} onChange={setFilters} errors={filterErrors} />

            {analytics.provisional && (
                <div className="analytics-notice">
                    <Notice tone="info" title="Provisional">
                        Results are not published yet, so these numbers come from the current grades and may still change.
                    </Notice>
                </div>
            )}
            {error !== null && !filterErrors && (
                <div className="analytics-notice">
                    <Notice tone="error" title="Could not refresh">{loadErrorMessage(error)} The numbers below are the last ones loaded.</Notice>
                </div>
            )}

            <div aria-busy={loading} className={loading ? 'analytics-loading' : undefined}>
                <AnalyticsSummary kpis={analytics.kpis} passRatio={analytics.passRatio} />

                <div className="exam-analytics-layout">
                    <div className="exam-analytics-layout__main">
                        <ScoreDistributionChart bands={analytics.distribution} />
                        <TrendChart points={analytics.trend} group={analytics.exam.group} />
                        <HardestQuestionsTable questions={analytics.questions} />
                    </div>
                    <aside className="exam-analytics-layout__sidebar">
                        <ExportPanel examId={analytics.exam.id} filters={filters} />
                    </aside>
                </div>
            </div>
        </>
    )
}
