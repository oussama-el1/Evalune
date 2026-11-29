import { Chip, Panel } from '@evalune/ui'
import type { ChoiceQuestionAnalysis } from '../grading-types'

interface AnswerDistributionTableProps {
    question: ChoiceQuestionAnalysis
}

export function AnswerDistributionTable({question}: AnswerDistributionTableProps) {
    return (
        <Panel
            title={`Q${question.questionNumber} answer distribution`}
            padded={false}
        >
            {question.answerDistribution.length > 0 ? (
                <div className="answer-distribution-table__container">
                    <table className="answer-distribution-table">
                        <thead>
                            <tr>
                                <th scope="col">Option</th>
                                <th scope="col">Text</th>
                                <th scope="col">Chosen</th>
                                <th scope="col">Key</th>
                            </tr>
                        </thead>

                        <tbody>
                            {question.answerDistribution.map((option) => (
                                <tr key={option.optionId}>
                                    <td>{option.optionId}</td>
                                    <td>{option.optionText}</td>
                                    <td>{option.chosenPercentage}%</td>
                                    <td>
                                        {option.isAnswerKey && (
                                            <Chip
                                                tone="success"
                                                icon="check"
                                            >
                                                Key
                                            </Chip>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="answer-distribution-table__empty">
                    No answer distribution is available.
                </p>
            )}
        </Panel>
    )
}
