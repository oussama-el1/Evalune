import { Panel } from '@evalune/ui'
import type { AnalyticsQuestionStat } from '@evalune/contracts'
import { formatNumber, formatPercent } from '../analytics-format'

interface HardestQuestionsTableProps {
    questions: AnalyticsQuestionStat[]
}

const SHOWN = 5

/** Lowest correct rate first. Discrimination below 0.2 suggests an unclear question. */
export function HardestQuestionsTable({ questions }: HardestQuestionsTableProps) {
    const hardest = questions
        .filter((question) => question.correctRate !== null)
        .sort((a, b) => a.correctRate! - b.correctRate! || a.number - b.number)
        .slice(0, SHOWN)

    return (
        <Panel title="Hardest questions" padded={false}>
            {hardest.length === 0 ? (
                <p className="analytics-empty">No counted student was given a question with these filters.</p>
            ) : (
                <div className="hardest-questions-table__container">
                    <table className="hardest-questions-table">
                        <thead>
                            <tr>
                                <th scope="col">Question</th>
                                <th scope="col">Correct</th>
                                <th scope="col">Average</th>
                                <th scope="col" title="Correct rate of the best 27% minus the worst 27%. Low or negative: check the question.">
                                    Discrimination
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {hardest.map((question) => (
                                <tr key={question.questionId}>
                                    <td>Q{question.number} · {question.text}</td>
                                    <td>{formatPercent(question.correctRate)}</td>
                                    <td>{question.averageScore === null ? '–' : `${formatNumber(question.averageScore)} / ${formatNumber(question.points)}`}</td>
                                    <td>
                                        {question.discrimination === null ? '–' : question.discrimination.toFixed(2)}
                                        {question.discrimination !== null && question.discrimination < 0.2 && (
                                            <span className="hardest-questions-table__flag"> · check</span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Panel>
    )
}
