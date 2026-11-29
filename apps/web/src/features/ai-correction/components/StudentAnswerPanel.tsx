import { Button, Panel } from '@evalune/ui'
import type { ShortAnswerReview } from '../grading-types'

interface StudentAnswerPanelProps {
    answer: ShortAnswerReview
    answerNumber: number
    totalAnswers: number
    reviewedAnswers: number
    isFirstAnswer: boolean
    isLastAnswer: boolean
    onPrevious: () => void
    onNext: () => void
}

export function StudentAnswerPanel({
    answer,
    answerNumber,
    totalAnswers,
    reviewedAnswers,
    isFirstAnswer,
    isLastAnswer,
    onPrevious,
    onNext,
}: StudentAnswerPanelProps) {
    return (
        <Panel
            title={answer.studentName}
            sub={`Answer ${answerNumber} of ${totalAnswers} · ${reviewedAnswers} reviewed`}
            actions={(
                <div className="short-answer-review__navigation">
                    <Button
                        type="button"
                        size="sm"
                        icon="chevronL"
                        disabled={isFirstAnswer}
                        onClick={onPrevious}
                    >
                        Previous
                    </Button>

                    <Button
                        type="button"
                        size="sm"
                        iconRight="chevronR"
                        disabled={isLastAnswer}
                        onClick={onNext}
                    >
                        Next
                    </Button>
                </div>
            )}
        >
            <p className="short-answer-review__student-answer">
                {answer.studentAnswer}
            </p>

            {answer.reviewed && (
                <p className="short-answer-review__reviewed">
                    Graded
                </p>
            )}
        </Panel>
    )
}
