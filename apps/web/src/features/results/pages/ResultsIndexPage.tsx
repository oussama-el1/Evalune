import { EmptyState, PageHeader, Panel } from '@evalune/ui'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { LinkButton } from '@/components/LinkButton'
import { resultsExams } from '../results-mock-data'
import '../styles/results.css'

export function ResultsIndexPage() {
    return (
        <>
            <PageHeader
                eyebrow="Review"
                title="Results"
                description="Publish results once grading and integrity decisions are complete."
            />

            <Panel padded={false}>
                {resultsExams.length > 0 ? (
                    <ul className="results-exam-list">
                        {resultsExams.map((exam) => (
                            <li
                                key={exam.id}
                                className="results-exam-list__item"
                            >
                                <div className="results-exam-list__information">
                                    <p className="results-exam-list__title">
                                        {exam.title}
                                    </p>

                                    <p className="results-exam-list__details">
                                        {exam.scheduledDate}
                                        {' · '}
                                        {exam.submittedCount}/{exam.studentCount} submitted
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
                ) : (
                    <div className="results-exam-list__empty">
                        <EmptyState
                            title="No results to publish"
                            body="Exams appear here after they close and enter the review stage."
                        />
                    </div>
                )}
            </Panel>
        </>
    )
}
