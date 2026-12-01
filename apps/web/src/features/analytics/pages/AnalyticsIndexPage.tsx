import { EmptyState, PageHeader, Panel } from '@evalune/ui'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import { analyticsExams } from '../analytics-mock-data'
import '../styles/analytics.css'

export function AnalyticsIndexPage() {
    return (
        <>
            <PageHeader
                eyebrow="Review"
                title="Analytics"
                description="Choose an exam, or compare across exams in the analytics dashboard."
            />

            <Panel padded={false}>
                {analyticsExams.length > 0 ? (
                    <ul className="analytics-exam-list">
                        {analyticsExams.map((exam) => (
                            <li
                                key={exam.id}
                                className="analytics-exam-list__item"
                            >
                                <div className="analytics-exam-list__information">
                                    <p className="analytics-exam-list__title">
                                        {exam.title}
                                    </p>

                                    <p className="analytics-exam-list__details">
                                        {exam.scheduledDate}
                                        {' · '}
                                        {exam.submittedCount}/{exam.studentCount} submitted
                                    </p>
                                </div>

                                <ExamStatusChip status={exam.status} />

                                <LinkButton
                                    size="sm"
                                    to={`/teacher/exams/${exam.id}/analytics`}
                                >
                                    Analytics
                                </LinkButton>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="analytics-exam-list__empty">
                        <EmptyState
                            title="No analytics available"
                            body="Exams appear here after students submit answers."
                        />
                    </div>
                )}
            </Panel>
        </>
    )
}
