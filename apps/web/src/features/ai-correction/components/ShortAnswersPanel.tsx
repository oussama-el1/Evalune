import { Panel, Progress } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'

interface ShortAnswersPanelProps {
    examId: string
    questionCount: number
    totalAnswerCount: number
    reviewedAnswerCount: number
    pendingSuggestionCount: number
    failedSuggestionCount: number
    aiSuggestionsAvailable: boolean
    /** US-36; hidden while 0. */
    similarAnswerCount?: number
}

/** Overview panel (US-35): how many short answers the teacher confirmed, and the state of the AI suggestions. */
export function ShortAnswersPanel({
    examId,
    questionCount,
    totalAnswerCount,
    reviewedAnswerCount,
    pendingSuggestionCount,
    failedSuggestionCount,
    aiSuggestionsAvailable,
    similarAnswerCount = 0,
}: ShortAnswersPanelProps) {
    const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
    const aiLine = !aiSuggestionsAvailable
        ? 'AI suggestions unavailable: grade by hand'
        : pendingSuggestionCount > 0
            ? `${plural(pendingSuggestionCount, 'suggestion')} still being prepared`
            : 'AI suggestions available'

    return (
        <Panel
            title="Short answers"
            sub={`${plural(questionCount, 'question')} · ${plural(totalAnswerCount, 'answer')}`}
        >
            <Progress
                value={reviewedAnswerCount}
                max={Math.max(totalAnswerCount, 1)}
                label={`${reviewedAnswerCount} of ${totalAnswerCount} short answers reviewed`}
            />

            <p className="grading-short-answers__progress">
                {reviewedAnswerCount} of {totalAnswerCount} reviewed · {aiLine}
                {failedSuggestionCount > 0 && ` · ${failedSuggestionCount} to grade by hand`}
            </p>
            <div className="grading-short-answers__actions">
                <LinkButton
                    variant="primary"
                    size="sm"
                    to={`/teacher/exams/${examId}/grading/short`}
                >
                    {reviewedAnswerCount === 0 ? 'Start reviewing' : 'Continue reviewing'}
                </LinkButton>

                {similarAnswerCount > 0 && (
                    <LinkButton size="sm" to={`/teacher/exams/${examId}/grading/similar`}>
                        Similar answers · {similarAnswerCount}
                    </LinkButton>
                )}
            </div>
        </Panel>
    )
}
