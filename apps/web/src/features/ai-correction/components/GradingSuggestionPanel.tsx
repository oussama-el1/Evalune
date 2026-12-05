import { LOW_CONFIDENCE_THRESHOLD } from '@evalune/contracts'
import { Button, Chip, Notice, Panel, type ChipTone } from '@evalune/ui'
import type { AiSuggestion } from '../grading-types'

interface GradingSuggestionPanelProps {
    suggestion: AiSuggestion
    aiAvailable: boolean
    maxPoints: number
    /** The reason as it arrives, while "Try again" streams; null otherwise. */
    streamingText: string | null
    busy: boolean
    onAccept: () => void
    onRetry: () => void
}

function confidenceTone(confidence: number): ChipTone {
    if (confidence >= 0.8) return 'success'
    if (confidence >= LOW_CONFIDENCE_THRESHOLD) return 'info'
    return 'warning'
}

/**
 * The AI suggestion (US-35). States: streaming, pending, ready, and unavailable
 * (TeacherShortAnswerReviewAiDown: the suggestion failed, or the AI is down and nothing is ready yet).
 */
export function GradingSuggestionPanel({
    suggestion,
    aiAvailable,
    maxPoints,
    streamingText,
    busy,
    onAccept,
    onRetry,
}: GradingSuggestionPanelProps) {
    if (streamingText !== null) {
        return (
            <Panel title="Suggestion">
                <p className="grading-suggestion__status">Writing a suggestion…</p>
                <p className="grading-suggestion__explanation" aria-live="polite">{streamingText}</p>
            </Panel>
        )
    }

    if (!aiAvailable && suggestion.status !== 'ready') {
        return (
            <Panel title="Suggestion">
                <Notice tone="warning" title="Suggestions unavailable">
                    The scoring assistant is not responding. Grade manually: nothing is lost. Suggestions will
                    return automatically.
                </Notice>
            </Panel>
        )
    }

    if (suggestion.status === 'failed') {
        return (
            <Panel title="Suggestion">
                <Notice
                    tone="warning"
                    title="Suggestion unavailable"
                    action={(
                        <Button type="button" size="sm" disabled={busy} onClick={onRetry}>
                            Try again
                        </Button>
                    )}
                >
                    {suggestion.reason ? `${suggestion.reason} ` : ''}Grade manually: nothing is lost.
                </Notice>
            </Panel>
        )
    }

    if (suggestion.status === 'pending' || suggestion.score === null) {
        return (
            <Panel title="Suggestion">
                <p className="grading-suggestion__status" role="status">
                    Preparing a suggestion… You can grade without waiting.
                </p>
            </Panel>
        )
    }

    const confidence = suggestion.confidence ?? 0
    const percent = Math.round(confidence * 100)
    const isLow = confidence < LOW_CONFIDENCE_THRESHOLD

    return (
        <Panel title="Suggestion">
            <div className="grading-suggestion__heading">
                <p className="grading-suggestion__score">
                    {suggestion.score}
                    <span>/{maxPoints}</span>
                </p>
                <Chip tone={confidenceTone(confidence)} icon={isLow ? 'alert' : 'check'}>
                    {percent}% confidence{isLow ? ' · check this one' : ''}
                </Chip>
            </div>

            {suggestion.reason && <p className="grading-suggestion__explanation">{suggestion.reason}</p>}

            <p className="grading-suggestion__disclaimer">A suggestion only. You make the final decision.</p>

            <Button type="button" variant="primary" className="grading-suggestion__accept" disabled={busy} onClick={onAccept}>
                Accept {suggestion.score}/{maxPoints}
                <kbd className="grading-kbd" aria-hidden="true">A</kbd>
            </Button>
            <Button type="button" size="sm" variant="tertiary" className="grading-suggestion__retry" disabled={busy} onClick={onRetry}>
                Ask the AI again
            </Button>
        </Panel>
    )
}
