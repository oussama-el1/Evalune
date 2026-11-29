import { PageHeader, Panel } from '@evalune/ui'
import { gradingExams } from '../grading-mock-data'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import '../styles/grading.css'

export function GradingIndexPage() {
    const pendingReviewCount = gradingExams.reduce((total, exam) => {
        return total + exam.pendingReviewCount
    }, 0)
    const reviewDescription = pendingReviewCount === 1
        ? '1 answer needs review.'
        : `${pendingReviewCount} answers need review.`

    return (
        <>
            <PageHeader
                eyebrow='Review'
                title='Grading'
                description={reviewDescription}
            />
            <Panel padded={false}>
                <ul className="grading-exam-list">
                    {gradingExams.map((exam) => (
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
                </ul>
            </Panel>
        </>
    )
}