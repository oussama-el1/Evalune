import { Button, Chip, Panel } from '@evalune/ui'
import type { ShortAnswerGradingResponse } from '../grading-types'

interface StudentAnswerPanelProps {
    grading: ShortAnswerGradingResponse
    answerNumber: number
    totalAnswers: number
    reviewedAnswers: number
    isFirstAnswer: boolean
    isLastAnswer: boolean
    onPrevious: () => void
    onNext: () => void
}

export function StudentAnswerPanel({
    grading,
    answerNumber,
    totalAnswers,
    reviewedAnswers,
    isFirstAnswer,
    isLastAnswer,
    onPrevious,
    onNext,
}: StudentAnswerPanelProps) {
    const isBlank = grading.answerText.trim() === ''

    return (
        <Panel
            title={grading.student.name}
            sub={`Answer ${answerNumber} of ${totalAnswers} · ${reviewedAnswers} reviewed`}
            actions={(
                <div className="short-answer-review__navigation">
                    <Button type="button" size="sm" icon="chevronL" disabled={isFirstAnswer} onClick={onPrevious}>
                        Prev
                    </Button>
                    <Button type="button" size="sm" iconRight="chevronR" disabled={isLastAnswer} onClick={onNext}>
                        Next
                    </Button>
                </div>
            )}
        >
            <p className="short-answer-review__student-answer">
                {isBlank ? <em>No answer was given.</em> : grading.answerText}
            </p>

            {grading.confirmedAt && grading.finalScore !== null && (
                <div className="short-answer-review__reviewed">
                    <Chip tone="success" icon="check">
                        Graded {grading.finalScore}/{grading.question.points}
                        {grading.confirmedBy ? ` by ${grading.confirmedBy.name}` : ''}
                    </Chip>
                </div>
            )}
        </Panel>
    )
}
