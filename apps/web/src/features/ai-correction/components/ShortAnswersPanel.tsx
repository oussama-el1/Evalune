import { Panel, Progress } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'

interface ShortAnswersPanelProps {
    examId: string
    /** Exam question numbers of the short questions ("Q3 and Q8"). */
    questionNumbers: number[]
    totalAnswerCount: number
    reviewedAnswerCount: number
    pendingSuggestionCount: number
    failedSuggestionCount: number
    aiSuggestionsAvailable: boolean
    /** US-36: open pairs, shown on the link when above 0. */
    similarAnswerCount?: number
}

/** Overview panel (US-35): how many short answers the teacher confirmed, and the state of the AI suggestions. */
export function ShortAnswersPanel({
    examId,
    questionNumbers,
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

    if (questionNumbers.length === 0) {
        return (
            <Panel title="Short answers">
                <p className="grading-panel-message">This exam has no short-answer questions.</p>
            </Panel>
        )
    }

    return (
        <Panel
            title="Short answers"
            sub={`${questionList(questionNumbers)} · ${plural(totalAnswerCount, 'answer')}`}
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

                {/* Always shown: the similar-answers check (US-36) starts from that page. */}
                <LinkButton size="sm" to={`/teacher/exams/${examId}/grading/similar`}>
                    {similarAnswerCount > 0 ? `Similar answers · ${similarAnswerCount}` : 'Similar answers'}
                </LinkButton>
            </div>
        </Panel>
    )
}

/** "Q3", "Q3 and Q8", "Q3, Q5 and Q8". */
function questionList(numbers: number[]): string {
    const labels = numbers.map((number) => `Q${number}`)
    return labels.length === 1 ? labels[0]! : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`
}
