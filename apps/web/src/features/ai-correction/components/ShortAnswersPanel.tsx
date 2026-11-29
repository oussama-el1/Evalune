import { Panel, Progress } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'

interface ShortAnswersPanelProps {
    examId: string
    questionNumbers: number[]
    totalAnswerCount: number
    reviewedAnswerCount: number
    similarAnswerCount: number
    aiSuggestionsAvailable: boolean
}

export function ShortAnswersPanel({
    examId,
    questionNumbers,
    totalAnswerCount,
    reviewedAnswerCount,
    similarAnswerCount,
    aiSuggestionsAvailable,
}: ShortAnswersPanelProps) {
    let questionLabel = questionNumbers
        .map((questionNumber) => `Q${questionNumber}`)
        .join(', ')

    const lastCommaIndex = questionLabel.lastIndexOf(',')

    if (lastCommaIndex !== -1) {
        questionLabel =
            questionLabel.slice(0, lastCommaIndex) +
            ' and' +
            questionLabel.slice(lastCommaIndex + 1)
    }

    return (
        <Panel
            title="Short answers"
            sub={`${questionLabel} · ${totalAnswerCount} ${
                totalAnswerCount === 1 ? 'answer' : 'answers'
            }`}
        >
            <Progress
                value={reviewedAnswerCount}
                max={totalAnswerCount}
                label={`${reviewedAnswerCount} of ${totalAnswerCount} short answers reviewed`}
            />

            <p className="grading-short-answers__progress">
                {reviewedAnswerCount} of {totalAnswerCount} reviewed
                {' · '}
                {aiSuggestionsAvailable ? 'AI suggestions available' : 'AI suggestions unavailable'}
            </p>
            <div className="grading-short-answers__actions">
                <LinkButton
                    variant="primary"
                    size="sm"
                    to={`/teacher/exams/${examId}/grading/short`}
                >
                    Continue reviewing
                </LinkButton>

                {similarAnswerCount > 0 && (
                    <LinkButton
                        size="sm"
                        to={`/teacher/exams/${examId}/grading/similar`}
                    >
                        Similar answers · {similarAnswerCount}
                    </LinkButton>
                )}
            </div>
        </Panel>
    )
}