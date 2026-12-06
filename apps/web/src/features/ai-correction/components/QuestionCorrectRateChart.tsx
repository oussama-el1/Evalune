import { Panel } from '@evalune/ui'
import type { ChoiceQuestionAnalysis } from '../grading-types'

interface QuestionCorrectRateChartProps {
    questions: ChoiceQuestionAnalysis[]
    /** The question whose distribution is shown below the chart. */
    selectedId?: string | null
    /** Clicking a bar shows that question's distribution. */
    onSelect?: (questionId: string) => void
}

/** One bar per QCM question; a possible key error is the warning colour (design TeacherQcmSummary). */
export function QuestionCorrectRateChart({ questions, selectedId, onSelect }: QuestionCorrectRateChartProps) {
    return (
        <Panel title="Correct rate by question">
            {questions.length > 0 ? (
                <>
                    <div className="question-correct-rate-chart">
                        {questions.map((question) => {
                            const warning = question.suggestedOptionId !== null
                            const barClass = [
                                'question-correct-rate-chart__bar',
                                warning && 'question-correct-rate-chart__bar--warning',
                            ].filter(Boolean).join(' ')
                            return (
                                <button
                                    key={question.id}
                                    type="button"
                                    className="question-correct-rate-chart__item"
                                    aria-pressed={selectedId === question.id}
                                    aria-label={`Q${question.questionNumber}: ${question.correctRate}% correct. Show its answer distribution`}
                                    onClick={() => onSelect?.(question.id)}
                                >
                                    <div className="question-correct-rate-chart__track">
                                        <div
                                            className={barClass}
                                            style={{ height: `${Math.max(question.correctRate, 2)}%` }}
                                            title={`${question.correctRate}% correct`}
                                        />
                                    </div>
                                    <span>Q{question.questionNumber}</span>
                                </button>
                            )
                        })}
                    </div>

                    <details className="question-correct-rate-chart__table">
                        <summary>View as table</summary>
                        <table className="answer-distribution-table">
                            <thead>
                                <tr>
                                    <th scope="col">Question</th>
                                    <th scope="col">Correct rate</th>
                                    <th scope="col">Possible key error</th>
                                </tr>
                            </thead>
                            <tbody>
                                {questions.map((question) => (
                                    <tr key={question.id}>
                                        <td>Q{question.questionNumber}</td>
                                        <td>{question.correctRate}%</td>
                                        <td>{question.suggestedOptionId !== null ? 'Yes' : ''}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </details>
                </>
            ) : (
                <p className="grading-panel-message">No choice-question statistics are available.</p>
            )}
        </Panel>
    )
}
