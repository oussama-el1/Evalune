import { Panel } from '@evalune/ui'
import type { HardestQuestionMetric } from '../analytics-types'

interface HardestQuestionsTableProps {
    questions: HardestQuestionMetric[]
}

export function HardestQuestionsTable({questions}: HardestQuestionsTableProps) {
    return (
        <Panel
            title="Hardest questions"
            padded={false}
        >
            <div className="hardest-questions-table__container">
                <table className="hardest-questions-table">
                    <thead>
                        <tr>
                            <th scope="col">Question</th>
                            <th scope="col">Correct</th>
                            <th scope="col">Discrimination</th>
                        </tr>
                    </thead>

                    <tbody>
                        {questions.map((question) => (
                            <tr key={question.questionNumber}>
                                <td>
                                    Q{question.questionNumber} · {question.questionText}
                                </td>
                                <td>{question.correctRate}%</td>
                                <td>{question.discrimination.toFixed(2)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Panel>
    )
}
