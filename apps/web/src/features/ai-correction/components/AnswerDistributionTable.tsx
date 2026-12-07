import { Button, Chip, IconButton, Panel } from '@evalune/ui'
import { optionLetter } from '../option-letter'
import type { LiveChoiceQuestionAnalysis } from '../grading-types'

interface AnswerDistributionTableProps {
    question: LiveChoiceQuestionAnalysis
    /** Shows "Make key" on the other options of a single-answer question. */
    canChangeKey: boolean
    onChangeKey: (optionId: string) => void
    onPreview: () => void
}

export function AnswerDistributionTable({ question, canChangeKey, onChangeKey, onPreview }: AnswerDistributionTableProps) {
    const showKeyAction = canChangeKey && question.type === 'qcm_single'

    return (
        <Panel
            title={`Q${question.questionNumber} answer distribution`}
            sub={questionFacts(question)}
            padded={false}
        >
            <div className="answer-distribution-table__question">
                <IconButton icon="eye" label={`Preview Q${question.questionNumber}`} onClick={onPreview} />
                <p>{question.questionText}</p>
                {question.imageUrl && <Chip icon="file">Has image</Chip>}
            </div>
            {question.answerDistribution.length > 0 ? (
                <div className="answer-distribution-table__container">
                    <table className="answer-distribution-table">
                        <thead>
                            <tr>
                                <th scope="col">Option</th>
                                <th scope="col">Text</th>
                                <th scope="col">Chosen</th>
                                <th scope="col">Key</th>
                                {showKeyAction && <th scope="col"><span className="sr-only">Action</span></th>}
                            </tr>
                        </thead>
                        <tbody>
                            {question.answerDistribution.map((option, index) => (
                                <tr key={option.optionId}>
                                    <td>{optionLetter(index)}</td>
                                    <td>{option.optionText}</td>
                                    <td>{option.chosenPercentage}%</td>
                                    <td>
                                        {option.isAnswerKey && <Chip tone="success" icon="check">Key</Chip>}
                                        {option.optionId === question.suggestedOptionId && (
                                            <Chip tone="warning" icon="alert">Most chosen</Chip>
                                        )}
                                    </td>
                                    {showKeyAction && (
                                        <td className="answer-distribution-table__action">
                                            {!option.isAnswerKey && (
                                                <Button size="sm" variant="tertiary" onClick={() => onChangeKey(option.optionId)}>
                                                    Make key
                                                </Button>
                                            )}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <p className="answer-distribution-table__empty">No answer distribution is available.</p>
            )}
        </Panel>
    )
}

function questionFacts(question: LiveChoiceQuestionAnalysis): string {
    const type = question.type === 'qcm_single' ? 'Single answer' : 'Multiple answers'
    const points = `${question.points} ${question.points === 1 ? 'point' : 'points'}`
    return `${type} · ${points} · ${question.correctRate}% correct · ${question.submittedCount} submitted`
}
