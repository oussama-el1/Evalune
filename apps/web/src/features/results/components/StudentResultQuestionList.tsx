import type { StudentResultQuestion } from '@evalune/contracts'
import { Chip, Icon, Panel, cx } from '@evalune/ui'
import { formatScore } from '../student-results-format'

/**
 * The per-question correction. What appears depends only on what the API sent: with `score_only` the
 * question has no `correctOptionIds`, `referenceAnswer` or `comment`, so none of them is drawn.
 */
export function StudentResultQuestionList({ questions }: { questions: StudentResultQuestion[] }) {
    return (
        <Panel title="Per-question results" padded={false}>
            <ol>
                {questions.map((question) => <QuestionRow key={question.questionId} question={question} />)}
            </ol>
        </Panel>
    )
}

function QuestionRow({ question }: { question: StudentResultQuestion }) {
    return (
        <li className="border-t border-line px-5 py-4 first:border-t-0">
            <div className="flex items-start gap-3">
                <span className="w-5 font-mono text-meta text-muted">{question.number}</span>
                <div className="min-w-0 flex-1">
                    <p className="text-[14px]">{question.text}</p>
                    {question.type === 'short' ? <ShortAnswer question={question} /> : <ChoiceAnswer question={question} />}
                    {question.comment && (
                        <p className="mt-2 text-[14px] text-ink-2">
                            <span className="font-medium">Teacher's comment.</span> {question.comment}
                        </p>
                    )}
                </div>
                <span className="flex items-center gap-2 whitespace-nowrap">
                    <ScoreChip question={question} />
                    <span className="font-mono text-[14px] tnum">{formatScore(question.score)}/{formatScore(question.points)}</span>
                </span>
            </div>
        </li>
    )
}

function ScoreChip({ question }: { question: StudentResultQuestion }) {
    if (question.score >= question.points) return <Chip tone="success" icon="check">Full marks</Chip>
    if (question.score > 0) return <Chip tone="warning">Partial</Chip>
    return <Chip tone="error" icon="x">No points</Chip>
}

function ChoiceAnswer({ question }: { question: StudentResultQuestion }) {
    const chosen = new Set(question.selectedOptionIds)
    const correct = question.correctOptionIds ? new Set(question.correctOptionIds) : null
    if (chosen.size === 0 && !correct) return <p className="mt-1 text-meta text-muted">You did not answer.</p>
    return (
        <ul className="mt-2 space-y-1 text-meta">
            {question.options.map((option) => {
                const mine = chosen.has(option.id)
                const right = correct?.has(option.id) ?? false
                if (!mine && !right) return correct ? <li key={option.id} className="text-muted">{option.text}</li> : null
                return (
                    <li key={option.id} className={cx('flex flex-wrap items-center gap-2', right && 'font-medium text-leaf')}>
                        {right && <Icon name="check" size={12} />}
                        <span>{option.text}</span>
                        {mine && <span className="text-muted">(your answer)</span>}
                        {right && <span className="sr-only">(correct answer)</span>}
                    </li>
                )
            })}
            {chosen.size === 0 && <li className="text-muted">You did not answer.</li>}
        </ul>
    )
}

function ShortAnswer({ question }: { question: StudentResultQuestion }) {
    return (
        <dl className="mt-2 space-y-2 text-meta">
            <div>
                <dt className="text-muted">Your answer</dt>
                <dd className="whitespace-pre-wrap">{question.answerText?.trim() || 'You did not answer.'}</dd>
            </div>
            {question.referenceAnswer && (
                <div>
                    <dt className="text-muted">Reference answer</dt>
                    <dd className="whitespace-pre-wrap text-leaf">{question.referenceAnswer}</dd>
                </div>
            )}
        </dl>
    )
}
