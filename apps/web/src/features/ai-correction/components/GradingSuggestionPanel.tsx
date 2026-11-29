import { Button, Chip, Notice, Panel, type ChipTone} from '@evalune/ui'
import type { GradingSuggestion } from '../grading-types'

interface GradingSuggestionPanelProps {
    suggestion: GradingSuggestion | null
    maxPoints: number
    onAccept: () => void
}

function confidenceTone(confidence: number): ChipTone {
    if (confidence >= 80) {
        return 'success'
    }

    if (confidence >= 60) {
        return 'info'
    }

    return 'warning'
}

export function GradingSuggestionPanel({suggestion, maxPoints, onAccept}: GradingSuggestionPanelProps) {
    return (
        <Panel title="Suggestion">
            {suggestion ? (
                <>
                    <div className="grading-suggestion__heading">
                        <p className="grading-suggestion__score">
                            {suggestion.score}
                            <span>/{maxPoints}</span>
                        </p>

                        <Chip
                            tone={confidenceTone(suggestion.confidence)}
                            icon={suggestion.confidence < 60 ? 'alert' : 'check'}
                        >
                            {suggestion.confidence}% confidence
                        </Chip>
                    </div>

                    <p className="grading-suggestion__explanation">
                        {suggestion.explanation}
                    </p>

                    <p className="grading-suggestion__disclaimer">
                        A suggestion only. You make the final decision.
                    </p>

                    <Button
                        type="button"
                        variant="primary"
                        className="grading-suggestion__accept"
                        onClick={onAccept}
                    >
                        Accept {suggestion.score}/{maxPoints}
                    </Button>
                </>
            ) : (
                <Notice
                    tone="warning"
                    title="Suggestions unavailable"
                >
                    The scoring assistant is not responding. Grade manually;
                    nothing is lost.
                </Notice>
            )}
        </Panel>
    )
}
