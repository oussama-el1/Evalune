import { Panel, Switch } from '@evalune/ui'
import type { ResultsVisibility } from '@evalune/contracts'

interface ResultsVisibilityPanelProps {
    visibility: ResultsVisibility
    notifyStudents: boolean
    disabled: boolean
    onVisibilityChange: (visibility: ResultsVisibility) => void
    onNotifyStudentsChange: (notifyStudents: boolean) => void
}

export function ResultsVisibilityPanel({
    visibility,
    notifyStudents,
    disabled,
    onVisibilityChange,
    onNotifyStudentsChange,
}: ResultsVisibilityPanelProps) {
    return (
        <Panel title="Visibility">
            <Switch
                checked={visibility === 'score_and_corrections'}
                disabled={disabled}
                label="Per-question correction"
                desc="Otherwise students only see their final score."
                onChange={(checked) => {
                    onVisibilityChange(
                        checked
                            ? 'score_and_corrections'
                            : 'score_only',
                    )
                }}
            />

            <div className="results-visibility__notification">
                <Switch
                    checked={notifyStudents}
                    disabled={disabled}
                    label="Notify students by email and in Evalune"
                    onChange={onNotifyStudentsChange}
                />
            </div>
        </Panel>
    )
}
