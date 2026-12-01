import { Panel } from '@evalune/ui'
import type { QuizAveragePoint } from '../analytics-types'

interface AverageByQuizChartProps {
    points: QuizAveragePoint[]
}

function chartPoints(points: QuizAveragePoint[], value: (point: QuizAveragePoint) => number): string {
    return points.map((point, index) => {
        const x = points.length === 1
            ? 50
            : (index / (points.length - 1)) * 100
        const y = 100 - (value(point) / 20) * 100

        return `${x},${y}`
    }).join(' ')
}

export function AverageByQuizChart({points}: AverageByQuizChartProps) {
    const examLine = chartPoints(points, (point) => point.examAverage)
    const departmentLine = chartPoints(
        points,
        (point) => point.departmentAverage,
    )

    return (
        <Panel title="Average by quiz">
            <div className="average-by-quiz-chart">
                <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="average-by-quiz-chart__plot"
                >
                    {[20, 40, 60, 80].map((y) => (
                        <line
                            key={y}
                            x1="0"
                            x2="100"
                            y1={y}
                            y2={y}
                            className="average-by-quiz-chart__grid-line"
                        />
                    ))}

                    <polyline
                        points={departmentLine}
                        className="average-by-quiz-chart__line average-by-quiz-chart__line--department"
                    />

                    <polyline
                        points={examLine}
                        className="average-by-quiz-chart__line"
                    />
                </svg>

                <div className="average-by-quiz-chart__labels">
                    {points.map((point) => (
                        <span key={point.label}>{point.label}</span>
                    ))}
                </div>

                <div className="average-by-quiz-chart__legend">
                    <span>
                        <i className="average-by-quiz-chart__legend-line" />
                        BIO 221
                    </span>
                    <span>
                        <i className="average-by-quiz-chart__legend-line average-by-quiz-chart__legend-line--department" />
                        Department
                    </span>
                </div>
            </div>
        </Panel>
    )
}
