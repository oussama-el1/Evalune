import { useEffect, useState } from 'react'
import { PageHeader, Panel } from '@evalune/ui'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { getGradingExams } from '../grading-api'
import type { GradingExamSummary } from '../grading-types'
import '../styles/grading.css'

export function GradingIndexPage() {
    const [exams, setExams] = useState<GradingExamSummary[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const organizationId = useCurrentOrganization()?.id

    useEffect(() => {
        if (!organizationId) return
        let cancelled = false
        setLoading(true)
        setError(false)

        getGradingExams(organizationId)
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

    const pendingReviewCount = exams.reduce((total, exam) => {
        return total + exam.pendingReviewCount
    }, 0)
    // "2 answers need review in Genetics Quiz 3." when they are all in one exam, as in the design.
    const examsToReview = exams.filter((exam) => exam.pendingReviewCount > 0)
    const where = examsToReview.length === 1 ? ` in ${examsToReview[0]!.title}` : ''
    let reviewDescription = `${pendingReviewCount} answers need review${where}.`
    if (pendingReviewCount === 1) reviewDescription = `1 answer needs review${where}.`
    if (pendingReviewCount === 0) reviewDescription = 'No answers need review.'
    if (loading) reviewDescription = 'Loading exams...'
    if (error) reviewDescription = 'Could not load exams.'

    return (
        <>
            <PageHeader
                eyebrow='Review'
                title='Grading'
                description={reviewDescription}
            />
            <Panel padded={false}>
                {loading && <p className="grading-panel-message grading-exam-list__message">Loading exams...</p>}
                {error && <p className="grading-panel-message grading-exam-list__message" role="alert">Could not load exams. Try refreshing the page.</p>}
                {!loading && !error && exams.length === 0 && (
                    <p className="grading-panel-message grading-exam-list__message">No exams are ready for grading yet.</p>
                )}
                {!loading && !error && exams.length > 0 && <ul className="grading-exam-list">
                    {exams.map((exam) => (
                        <li
                            key={exam.id}
                            className="grading-exam-list__item"
                        >
                            <div className="grading-exam-list__information">
                                <p className="grading-exam-list__title">
                                    {exam.title}
                                </p>

                                <p className="grading-exam-list__details">
                                    {exam.scheduledDate}
                                    {' · '}
                                    {exam.submittedCount}/{exam.studentCount} submitted
                                </p>
                            </div>

                            <ExamStatusChip status={exam.status} />

                            <LinkButton
                                size="sm"
                                to={`/teacher/exams/${exam.id}/grading`}
                            >
                                Grade
                            </LinkButton>
                        </li>
                    ))}
                </ul>}
            </Panel>
        </>
    )
}
