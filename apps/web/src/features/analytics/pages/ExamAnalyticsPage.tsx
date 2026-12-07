import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { Notice } from '@evalune/ui'
import type { AnalyticsLiveEvent, ExamAnalyticsFilters, ExamAnalyticsResponse } from '@evalune/contracts'
import { ExamHeader, type ExamHeaderExam } from '@/components/exam/ExamHeader'
import { getOwnedExam } from '@/features/exam-settings/draft-exam-api'
import { ApiError } from '@/lib/api'
import { ExportPanel } from '@/features/exports/components/ExportPanel'
import { getExamAnalytics } from '../analytics-api'
import { AnalyticsFiltersBar } from '../components/AnalyticsFiltersBar'
import { AnalyticsSummary } from '../components/AnalyticsSummary'
import { HardestQuestionsTable } from '../components/HardestQuestionsTable'
import { LiveStatus } from '../components/LiveStatus'
import { OutcomesDonut } from '../components/OutcomesDonut'
import { ScoreDistributionChart } from '../components/ScoreDistributionChart'
import { TrendChart } from '../components/TrendChart'
import { useAnalyticsLive } from '../useAnalyticsLive'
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
    const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
    const [reload, setReload] = useState(0)
    /** The next load is a live refresh: no busy state, and a failure keeps the numbers on screen quietly. */
    const silent = useRef(false)
    const { search } = useLocation()

    useEffect(() => {
        let cancelled = false
        const refresh = silent.current
        silent.current = false
        if (!refresh) setLoading(true)
        getExamAnalytics(examId, filters).then(
            (body) => { if (!cancelled) { setAnalytics(body); setError(null); setUpdatedAt(new Date()) } },
            (cause: unknown) => { if (!cancelled && !refresh) setError(cause) },
        ).finally(() => { if (!cancelled) setLoading(false) })
        return () => { cancelled = true }
    }, [examId, filters, reload])

    // Live: this exam, or another exam of its trend line, changed.
    const watched = useRef(new Set<string>())
    watched.current = new Set([examId, ...(analytics?.trend.map((point) => point.examId) ?? [])])
    const onLiveChange = useCallback((events: AnalyticsLiveEvent[]) => {
        if (events.length > 0 && !events.some((event) => watched.current.has(event.examId))) return
        silent.current = true
        setReload((count) => count + 1)
    }, [])
    const live = useAnalyticsLive(onLiveChange)

    const filterErrors = error instanceof ApiError && error.status === 422 ? error.fieldErrors : undefined
    if (!analytics) {
        if (filterErrors) return <AnalyticsFiltersBar variant="exam" value={filters} onChange={setFilters} errors={filterErrors} />
        if (error) return <AnalyticsUnavailable examId={examId} message={loadErrorMessage(error)} />
        return <p className="analytics-empty">Loading statistics...</p>
    }

    return (
        <>
            <ExamHeader exam={analytics.exam} active="analytics" />

            <AnalyticsFiltersBar
                variant="exam"
                value={filters}
                onChange={setFilters}
                errors={filterErrors}
                live={<LiveStatus state={live} updatedAt={updatedAt} />}
            />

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
                        <TrendChart points={analytics.trend} group={analytics.exam.group} search={search} />
                        <HardestQuestionsTable questions={analytics.questions} />
                    </div>
                    <aside className="exam-analytics-layout__sidebar">
                        <ExportPanel examId={analytics.exam.id} filters={filters} />
                        <OutcomesDonut outcomes={analytics.outcomes} passRatio={analytics.passRatio} />
                    </aside>
                </div>
            </div>
        </>
    )
}

/** The exam's header and tabs stay when its statistics can't be shown (for example while it is Open). */
function AnalyticsUnavailable({ examId, message }: { examId: string; message: string }) {
    const [exam, setExam] = useState<ExamHeaderExam | null>(null)

    useEffect(() => {
        const controller = new AbortController()
        getOwnedExam(examId, controller.signal).then(
            (body) => { if (!controller.signal.aborted) setExam(body.status === 'draft' ? { ...body, code: null } : body) },
            () => undefined,
        )
        return () => controller.abort()
    }, [examId])

    return (
        <>
            {exam && <ExamHeader exam={exam} active="analytics" />}
            <Notice tone="info" title="No statistics yet">{message}</Notice>
        </>
    )
}
