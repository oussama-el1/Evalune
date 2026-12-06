import { Panel } from '@evalune/ui'
import type { ResultsVisibility } from '@evalune/contracts'

interface ResultsVisibilityPanelProps {
    visibility: ResultsVisibility
}

/** Read only: results visibility is an exam setting, chosen when the exam is created (decision E12). */
export function ResultsVisibilityPanel({ visibility }: ResultsVisibilityPanelProps) {
    return (
        <Panel title="Visibility">
            <p className="results-visibility__value">
                {visibility === 'score_and_corrections'
                    ? 'Students see their score and the per-question correction.'
                    : 'Students see their final score only.'}
            </p>
            <p className="results-visibility__hint">
                Set in the exam settings. Students see nothing before you publish.
            </p>
        </Panel>
    )
}
