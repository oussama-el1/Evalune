import { Button, Chip, Panel } from '@evalune/ui'
import type { SimilarAnswerPair } from '../grading-types'

interface SimilarAnswerCaseCardProps {
    pair: SimilarAnswerPair
    /** False outside Closed and In review: the buttons are hidden. */
    canDecide: boolean
    busy: boolean
    onDismiss: (pairId: string) => void
    onEscalate: (pairId: string) => void
}

const statusLabels = {
    open: null,
    dismissed: 'Dismissed',
    escalated: 'Escalated',
} as const

function submittedTime(iso: string | null): string {
    if (!iso) return 'not submitted'
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** One pair of similar answers, side by side (US-36). */
export function SimilarAnswerCaseCard({ pair, canDecide, busy, onDismiss, onEscalate }: SimilarAnswerCaseCardProps) {
    const [first, second] = pair.answers
    const statusLabel = statusLabels[pair.status]

    return (
        <Panel
            title={`Q${pair.questionNumber}  ·  ${Math.round(pair.score * 100)}% similar`}
            sub={`SIMILAR_ANSWERS · ${first.student.name} and ${second.student.name}`}
        >
            {statusLabel && (
                <p className="mb-3">
                    <Chip tone={pair.status === 'escalated' ? 'warning' : 'neutral'}>{statusLabel}</Chip>
                </p>
            )}

            <div className="similar-answer-case__answers">
                {pair.answers.map((side) => (
                    <article key={side.answerId} className="similar-answer-case__answer">
                        <p className="similar-answer-case__student">
                            <strong>{side.student.name}</strong>
                            <span>submitted {submittedTime(side.submittedAt)}</span>
                        </p>
                        <p className="similar-answer-case__text">{side.text}</p>
                    </article>
                ))}
            </div>

            {canDecide && pair.status !== 'escalated' && (
                <div className="similar-answer-case__actions">
                    {pair.status === 'open' && (
                        <Button type="button" size="sm" disabled={busy} onClick={() => onDismiss(pair.id)}>
                            Dismiss
                        </Button>
                    )}
                    <Button type="button" variant="primary" size="sm" disabled={busy} onClick={() => onEscalate(pair.id)}>
                        Open integrity review
                    </Button>
                </div>
            )}
        </Panel>
    )
}
