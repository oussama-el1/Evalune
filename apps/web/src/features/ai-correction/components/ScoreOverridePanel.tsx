import { Button, Field, Input, Panel, Textarea } from '@evalune/ui'

interface ScoreOverridePanelProps {
    /** "Override" next to a suggestion, "Score" when grading by hand. */
    title: string
    maxPoints: number
    score: number | null
    comment: string
    onScoreChange: (score: number | null) => void
    onCommentChange: (comment: string) => void
    onSave: () => void
    saving: boolean
    /** The exam is no longer graded: the score and comment are shown but can't change. */
    readOnly?: boolean
    /** A refusal from the server (409, 422…), shown under the button. */
    error: string | null
}

/** Whole-point buttons (0…max) as in the design, when the question has at most this many whole points. */
const MAX_SCORE_BUTTONS = 10

export function scoreButtonsFor(maxPoints: number): number[] | null {
    return Number.isInteger(maxPoints) && maxPoints >= 1 && maxPoints <= MAX_SCORE_BUTTONS
        ? Array.from({ length: maxPoints + 1 }, (_, value) => value)
        : null
}

export function ScoreOverridePanel({
    title,
    maxPoints,
    score,
    comment,
    onScoreChange,
    onCommentChange,
    onSave,
    saving,
    readOnly = false,
    error,
}: ScoreOverridePanelProps) {
    const buttons = scoreButtonsFor(maxPoints)
    const scoreIsInRange = score !== null && Number.isFinite(score) && score >= 0 && score <= maxPoints
    const scoreHasValidPrecision = score === null || Math.abs(score * 100 - Math.round(score * 100)) < 0.000001
    const scoreIsValid = scoreIsInRange && scoreHasValidPrecision

    let scoreError: string | undefined
    if (score !== null && !scoreIsInRange) scoreError = `Score must be between 0 and ${maxPoints}.`
    else if (!scoreHasValidPrecision) scoreError = 'Score can have at most 2 decimal places.'

    return (
        <Panel title={title}>
            {buttons ? (
                <div className="score-override__buttons" role="radiogroup" aria-label={`Score out of ${maxPoints}`}>
                    {buttons.map((value) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={score === value}
                            className="score-override__button"
                            disabled={readOnly}
                            onClick={() => onScoreChange(value)}
                        >
                            {value}
                        </button>
                    ))}
                </div>
            ) : (
                <Field label="Score" error={scoreError}>
                    <div className="score-override__score-input">
                        <Input
                            type="number"
                            min={0}
                            max={maxPoints}
                            step="0.01"
                            value={score ?? ''}
                            placeholder="0"
                            disabled={readOnly}
                            onChange={(event) => {
                                const value = event.target.value
                                onScoreChange(value === '' ? null : Number(value))
                            }}
                        />
                        <span>/{maxPoints}</span>
                    </div>
                </Field>
            )}

            <div className="score-override__comment">
                <Textarea
                    rows={3}
                    aria-label="Comment for the student (optional)"
                    placeholder="Comment for the student (optional)"
                    value={comment}
                    disabled={readOnly}
                    onChange={(event) => onCommentChange(event.target.value)}
                />
            </div>

            {!readOnly && (
                <Button
                    type="button"
                    className="score-override__save"
                    disabled={!scoreIsValid}
                    loading={saving}
                    onClick={onSave}
                >
                    {score === null ? `Save –/${maxPoints}` : `Save ${score}/${maxPoints}`}
                </Button>
            )}

            {error && <p className="score-override__error" role="alert">{error}</p>}
        </Panel>
    )
}
