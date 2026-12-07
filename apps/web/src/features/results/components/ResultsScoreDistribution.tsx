import { Panel } from '@evalune/ui'
import type { ResultsScoreBand } from '../results-types'

interface ResultsScoreDistributionProps {
    bands: ResultsScoreBand[]
}

export function ResultsScoreDistribution({bands}: ResultsScoreDistributionProps) {
    const largestStudentCount = Math.max(
        ...bands.map((band) => band.studentCount),
        1,
    )

    return (
        <Panel title="Score distribution" className="results-score-panel" bodyClassName="results-score-panel__body">
            <div className="results-score-distribution">
                {bands.map((band) => (
                    <div
                        key={band.label}
                        className="results-score-distribution__item"
                    >
                        <span className="results-score-distribution__count">
                            {band.studentCount}
                        </span>

                        <div className="results-score-distribution__track">
                            <div
                                className="results-score-distribution__bar"
                                style={{
                                    height: `${(band.studentCount / largestStudentCount) * 100}%`,
                                }}
                                title={`${band.studentCount} students`}
                            />
                        </div>

                        <span className="results-score-distribution__label">
                            {band.label}
                        </span>
                    </div>
                ))}
            </div>
        </Panel>
    )
}
