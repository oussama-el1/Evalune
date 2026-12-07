import { useEffect, useRef } from 'react'
import { LOW_CONFIDENCE_THRESHOLD } from '@evalune/contracts'
import { Button, Chip, Notice, Panel, type ChipTone } from '@evalune/ui'
import type { AiSuggestion } from '../grading-types'
import { useTypewriter } from '../use-typewriter'

interface GradingSuggestionPanelProps {
    /** The reason types out again each time another answer opens. */
    answerId: string
    suggestion: AiSuggestion
    aiAvailable: boolean
    /** False when the server would refuse a new suggestion (exam no longer graded, or the AI refused the answer). */
    canRequest: boolean
    /** The exam is no longer graded: the suggestion can't be accepted. */
    scoresLocked: boolean
    maxPoints: number
    /** The reason as it arrives while a suggestion streams; null otherwise. */
    streamingText: string | null
    /** Set only when asking the AI failed during this visit (the AI service has a problem, or refused). */
    failure: SuggestionFailure | null
    busy: boolean
    onAccept: () => void
    onRetry: () => void
}

export interface SuggestionFailure {
    message: string
    /** False when asking again cannot help (e.g. the question has no reference answer). */
    canRetry: boolean
}

function TypingCaret() {
    return <span className="grading-suggestion__caret" aria-hidden="true" />
}

function confidenceTone(confidence: number): ChipTone {
    if (confidence >= 0.8) return 'success'
    if (confidence >= LOW_CONFIDENCE_THRESHOLD) return 'info'
    return 'warning'
}

/**
 * The AI suggestion (US-35). The page streams a suggestion automatically for every answer without a ready one,
 * so the states are: streaming, ready, preparing (about to stream or waiting), and unavailable, which shows only
 * when the AI service has a problem (TeacherShortAnswerReviewAiDown).
 */
export function GradingSuggestionPanel({
    answerId,
    suggestion,
    aiAvailable,
    canRequest,
    scoresLocked,
    maxPoints,
    streamingText,
    failure,
    busy,
    onAccept,
    onRetry,
}: GradingSuggestionPanelProps) {
    const reason = suggestion.reason ?? ''
    // A reason the teacher just watched stream in is not typed a second time.
    const lastStreamed = useRef<string | null>(null)
    useEffect(() => {
        if (streamingText !== null) lastStreamed.current = streamingText
    }, [streamingText])
    const typedReason = useTypewriter(reason, answerId, reason !== lastStreamed.current)

    if (streamingText !== null) {
        return (
            <Panel title="Suggestion">
                <p className="grading-suggestion__status">Writing a suggestion…</p>
                <p className="grading-suggestion__explanation" aria-live="polite">
                    {streamingText}
                    <TypingCaret />
                </p>
            </Panel>
        )
    }

    const ready = suggestion.status === 'ready' && suggestion.score !== null

    // No suggestion will come: say why instead of "Preparing…" or "will return automatically".
    if (!ready && !canRequest && !failure) {
        return (
            <Panel title="Suggestion">
                <p className="grading-suggestion__status">
                    {suggestion.reason
                        ?? (scoresLocked ? 'No suggestion for this answer.' : 'No suggestion for this answer. Grade it by hand: nothing is lost.')}
                </p>
            </Panel>
        )
    }

    if (!ready && !aiAvailable) {
        return (
            <Panel title="Suggestion">
                <Notice tone="warning" title="Suggestions unavailable">
                    The scoring assistant is not responding. Grade manually: nothing is lost. Suggestions will
                    return automatically.
                </Notice>
            </Panel>
        )
    }

    if (!ready && failure) {
        return (
            <Panel title="Suggestion">
                <Notice
                    tone="warning"
                    title={failure.canRetry ? 'Suggestion unavailable' : 'Grade this answer by hand'}
                    action={failure.canRetry ? (
                        <Button type="button" size="sm" disabled={busy} onClick={onRetry}>
                            Try again
                        </Button>
                    ) : undefined}
                >
                    {failure.message}
                </Notice>
            </Panel>
        )
    }

    if (!ready) {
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

            {reason && (
                <p className="grading-suggestion__explanation" aria-live="polite">
                    {typedReason}
                    {typedReason.length < reason.length && <TypingCaret />}
                </p>
            )}

            <p className="grading-suggestion__disclaimer">A suggestion only. You make the final decision.</p>

            {!scoresLocked && (
                <Button type="button" variant="primary" className="grading-suggestion__accept" disabled={busy} onClick={onAccept}>
                    Accept {suggestion.score}/{maxPoints}
                    <kbd className="grading-kbd" aria-hidden="true">A</kbd>
                </Button>
            )}
            {canRequest && (
                <Button type="button" size="sm" variant="tertiary" className="grading-suggestion__retry" disabled={busy} onClick={onRetry}>
                    Ask the AI again
                </Button>
            )}
        </Panel>
    )
}
