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
    /** A refusal from the server (409, 422…), shown under the button. */
    error: string | null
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
    error,
}: ScoreOverridePanelProps) {
    const scoreIsInRange =
        score !== null &&
        Number.isFinite(score) &&
        score >= 0 &&
        score <= maxPoints
    const scoreHasValidPrecision =
        score === null ||
        Math.abs(score * 100 - Math.round(score * 100)) < 0.000001
    
    const scoreIsValid = scoreIsInRange && scoreHasValidPrecision

    let scoreError: string | undefined

    if (score !== null && !scoreIsInRange) {
        scoreError = `Score must be between 0 and ${maxPoints}.`
    } else if (!scoreHasValidPrecision) {
        scoreError = 'Score can have at most 2 decimal places.'
    }

    return (
        <Panel title={title}>
            <Field
                label="Score"
                error={scoreError}
            >
                <div className="score-override__score-input">
                    <Input
                        type="number"
                        min={0}
                        max={maxPoints}
                        step="0.01"
                        value={score ?? ''}
                        placeholder="0"
                        onChange={(event) => {
                            const value = event.target.value

                            onScoreChange(
                                value === '' ? null : Number(value),
                            )
                        }}
                    />

                    <span>/{maxPoints}</span>
                </div>
            </Field>

            <div className="score-override__comment">
                <Field
                    label="Comment for the student"
                    optional
                >
                    <Textarea
                        rows={4}
                        value={comment}
                        onChange={(event) => {
                            onCommentChange(event.target.value)
                        }}
                    />
                </Field>
            </div>

            <Button
                type="button"
                className="score-override__save"
                disabled={!scoreIsValid}
                loading={saving}
                onClick={onSave}
            >
                {score === null
                    ? `Save —/${maxPoints}`
                    : `Save ${score}/${maxPoints}`}
            </Button>

            {error && (
                <p className="score-override__error" role="alert">
                    {error}
                </p>
            )}
        </Panel>
    )
}
