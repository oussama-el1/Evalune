import { useEffect, useState } from 'react'
import { EmptyState, PageHeader, Panel } from '@evalune/ui'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { getResultsExams } from '../results-api'
import type { ResultsExamSummary } from '../results-types'
import '../styles/results.css'

function formatDate(iso: string | null): string {
    if (!iso) return 'Not scheduled'
    return new Date(iso).toLocaleDateString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    })
}

export function ResultsIndexPage() {
    const [exams, setExams] = useState<ResultsExamSummary[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const organizationId = useCurrentOrganization()?.id

    useEffect(() => {
        if (!organizationId) return
        let cancelled = false
        setLoading(true)
        setError(false)

        getResultsExams(organizationId)
            .then((data) => {
                if (!cancelled) setExams(data)
            })
            .catch(() => {
                if (!cancelled) setError(true)
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })

        return () => { cancelled = true }
    }, [organizationId])

    return (
        <>
            <title>Results · Evalune</title>
            <PageHeader
                eyebrow="Review"
                title="Results"
                description="Publish results once grading and integrity decisions are complete."
            />

            <Panel padded={false}>
                {loading && <p className="results-exam-list__message">Loading exams...</p>}
                {error && (
                    <p className="results-exam-list__message" role="alert">
                        Could not load exams. Try refreshing the page.
                    </p>
                )}
                {!loading && !error && exams.length === 0 && (
                    <div className="results-exam-list__empty">
                        <EmptyState
                            title="No results to publish"
                            body="Exams appear here after they close and enter the review stage."
                        />
                    </div>
                )}
                {!loading && !error && exams.length > 0 && (
                    <ul className="results-exam-list">
                        {exams.map((exam) => (
                            <li
                                key={exam.id}
                                className="results-exam-list__item"
                            >
                                <div className="results-exam-list__information">
                                    <p className="results-exam-list__title">
                                        {exam.title}
                                    </p>

                                    <p className="results-exam-list__details">
                                        {formatDate(exam.windowStartsAt)}
                                        {' · '}
                                        {exam.submittedCount}/{exam.studentCount} submitted
                                        {exam.publishedAt && ` · Published ${formatDate(exam.publishedAt)}`}
                                    </p>
                                </div>

                                <ExamStatusChip status={exam.status} />

                                <LinkButton
                                    size="sm"
                                    to={`/teacher/exams/${exam.id}/results`}
                                >
                                    Results
                                </LinkButton>
                            </li>
                        ))}
                    </ul>
                )}
            </Panel>
        </>
    )
}
