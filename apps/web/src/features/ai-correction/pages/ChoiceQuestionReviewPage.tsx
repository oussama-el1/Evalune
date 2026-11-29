import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Button, ConfirmDialog, Notice } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { AnswerDistributionTable } from '../components/AnswerDistributionTable'
import { QuestionCorrectRateChart } from '../components/QuestionCorrectRateChart'
import { choiceQuestionAnalysesByExamId, gradingExams} from '../grading-mock-data'
import type { ChoiceQuestionAnalysis } from '../grading-types'
import '../styles/grading.css'

export function ChoiceQuestionReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const initialQuestions = examId
        ? choiceQuestionAnalysesByExamId[examId] ?? []
        : []
    const initialSelectedQuestion = initialQuestions.find((question) => {
        return question.suggestedOptionId !== null
    }) ?? initialQuestions.find((question) => {
        return question.answerDistribution.length > 0
    })

    const [questions, setQuestions] = useState<ChoiceQuestionAnalysis[]>(() => {
        return initialQuestions.map((question) => ({
            ...question,
            answerDistribution: question.answerDistribution.map((option) => ({
                ...option,
            })),
        }))
    })
    const [selectedQuestionId] = useState(initialSelectedQuestion?.id ?? null)
    const [keyWasChanged, setKeyWasChanged] = useState(false)
    const [confirmKeyChange, setConfirmKeyChange] = useState(false)

    const exam = gradingExams.find((gradingExam) => {
        return gradingExam.id === examId
    })
    const selectedQuestion = questions.find((question) => {
        return question.id === selectedQuestionId
    })

    if (!exam || !selectedQuestion) {
        return <Navigate to="/teacher/grading" replace />
    }

    function changeAnswerKey(optionId: string) {
        setQuestions((currentQuestions) => {
            return currentQuestions.map((question) => {
                if (question.id !== selectedQuestionId) {
                    return question
                }

                const newAnswerKey = question.answerDistribution.find((option) => {
                    return option.optionId === optionId
                })

                if (!newAnswerKey) {
                    return question
                }

                return {
                    ...question,
                    correctRate: newAnswerKey.chosenPercentage,
                    suggestedOptionId: null,
                    answerDistribution: question.answerDistribution.map((option) => ({
                        ...option,
                        isAnswerKey: option.optionId === optionId,
                    })),
                }
            })
        })
        setKeyWasChanged(true)
    }

    const suggestedOptionId = selectedQuestion.suggestedOptionId

    return (
        <>
            <ExamHeader
                exam={exam}
                active="grading"
            />

            <div className="choice-question-review-page">
                {suggestedOptionId ? (
                    <Notice
                        tone="warning"
                        title={`Possible answer-key error on Q${selectedQuestion.questionNumber}`}
                        action={(
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    setConfirmKeyChange(true)
                                }}
                            >
                                Change key to {suggestedOptionId}
                            </Button>
                        )}
                    >
                        {selectedQuestion.questionText} Only{' '}
                        {selectedQuestion.correctRate}% selected the current key.
                    </Notice>
                ) : keyWasChanged ? (
                    <Notice
                        tone="success"
                        title={`Answer key updated for Q${selectedQuestion.questionNumber}`}
                    >
                        The distribution and correct rate now use the new answer key.
                    </Notice>
                ) : null}

                <QuestionCorrectRateChart questions={questions} />

                <AnswerDistributionTable question={selectedQuestion} />
            </div>

            <ConfirmDialog
                open={confirmKeyChange}
                onClose={() => {
                    setConfirmKeyChange(false)
                }}
                onConfirm={() => {
                    if (suggestedOptionId) {
                        changeAnswerKey(suggestedOptionId)
                    }
                }}
                title={`Change the Q${selectedQuestion.questionNumber} answer key to ${suggestedOptionId}?`}
                body={(
                    <p>
                        All {exam.submittedCount} submissions are regraded.
                        Students are not notified until results are published.
                    </p>
                )}
                confirmLabel="Change and regrade"
            />
        </>
    )
}
