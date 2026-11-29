import { Panel } from '@evalune/ui'
import type { ChoiceQuestionAnalysis } from '../grading-types'

interface QuestionCorrectRateChartProps {
    questions: ChoiceQuestionAnalysis[]
}

export function QuestionCorrectRateChart({questions}: QuestionCorrectRateChartProps) {
    return (
        <Panel title="Correct rate by question">
            {questions.length > 0 ? (
                <div className="question-correct-rate-chart">
                    {questions.map((question) => {
                        const hasPossibleKeyError =
                            question.suggestedOptionId !== null

                        return (
                            <div
                                key={question.id}
                                className="question-correct-rate-chart__item"
                            >
                                <div className="question-correct-rate-chart__track">
                                    <div
                                        className={
                                            hasPossibleKeyError
                                                ? 'question-correct-rate-chart__bar question-correct-rate-chart__bar--warning'
                                                : 'question-correct-rate-chart__bar'
                                        }
                                        style={{
                                            height: `${question.correctRate}%`,
                                        }}
                                        title={`${question.correctRate}% correct`}
                                    />
                                </div>

                                <span>Q{question.questionNumber}</span>
                            </div>
                        )
                    })}
                </div>
            ) : (
                <p className="grading-panel-message">
                    No choice-question statistics are available.
                </p>
            )}
        </Panel>
    )
}
