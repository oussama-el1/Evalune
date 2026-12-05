import { Button, Panel } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import type { SimilarAnswerCase } from '../grading-types'

interface SimilarAnswerCaseCardProps {
    similarityCase: SimilarAnswerCase
    onDismiss: (caseId: string) => void
}

export function SimilarAnswerCaseCard({similarityCase, onDismiss}: SimilarAnswerCaseCardProps) {
    const students = [
        similarityCase.firstStudent,
        similarityCase.secondStudent,
    ]

    return (
        <Panel
            title={`Q${similarityCase.questionNumber}  ·  ${similarityCase.similarityPercentage}% similar`}
            sub={`Similar Answers · ${similarityCase.firstStudent.studentName} and ${similarityCase.secondStudent.studentName}`}
        >
            <div className="similar-answer-case__answers">
                {students.map((student) => (
                    <article
                        key={student.studentId}
                        className="similar-answer-case__answer"
                    >
                        <p className="similar-answer-case__student">
                            <strong>{student.studentName}</strong>
                            <span>submitted {student.submittedAt}</span>
                        </p>

                        <p className="similar-answer-case__text">
                            {student.answerText}
                        </p>
                    </article>
                ))}
            </div>

            <div className="similar-answer-case__actions">
                <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                        onDismiss(similarityCase.id)
                    }}
                >
                    Dismiss
                </Button>

                <LinkButton
                    variant="primary"
                    size="sm"
                    to={`/teacher/exams/${similarityCase.examId}/integrity/${similarityCase.id}`}
                >
                    Open integrity review
                </LinkButton>
            </div>
        </Panel>
    )
}
