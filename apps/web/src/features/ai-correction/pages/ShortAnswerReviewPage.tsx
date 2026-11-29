import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { GradingSuggestionPanel } from '../components/GradingSuggestionPanel'
import { ScoreOverridePanel } from '../components/ScoreOverridePanel'
import { ShortAnswerQuestionPanel } from '../components/ShortAnswerQuestionPanel'
import { StudentAnswerPanel } from '../components/StudentAnswerPanel'
import { gradingExams, gradingOverviewByExamId, shortAnswerReviewsByExamId} from '../grading-mock-data'
import type { ShortAnswerReview } from '../grading-types'
import '../styles/grading.css'

export function ShortAnswerReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const initialAnswers = examId
        ? shortAnswerReviewsByExamId[examId] ?? []
        : []
    const [answers, setAnswers] = useState<ShortAnswerReview[]>(() => {
        return initialAnswers.map((answer) => ({ ...answer }))
    })
    const [currentAnswerIndex, setCurrentAnswerIndex] = useState(0)
    const [selectedScore, setSelectedScore] = useState<number | null>(
        initialAnswers[0]?.score ?? null,
    )
    const [comment, setComment] = useState(
        initialAnswers[0]?.comment ?? '',
    )

    const exam = gradingExams.find((gradingExam) => {
        return gradingExam.id === examId
    })
    const overview = exam
        ? gradingOverviewByExamId[exam.id]
        : undefined
    const currentAnswer = answers[currentAnswerIndex]

    if (!exam || !overview || !currentAnswer) {
        return <Navigate to="/teacher/grading" replace />
    }

    const isFirstAnswer = currentAnswerIndex === 0
    const isLastAnswer = currentAnswerIndex === answers.length - 1
    const initialReviewedCount = initialAnswers.filter((answer) => {
        return answer.reviewed
    }).length
    const currentReviewedCount = answers.filter((answer) => {
        return answer.reviewed
    }).length
    const reviewedAnswerCount =
        overview.reviewedShortAnswerCount +
        currentReviewedCount -
        initialReviewedCount

    function showAnswer(answerIndex: number) {
        const nextAnswer = answers[answerIndex]

        if (!nextAnswer) {
            return
        }

        setCurrentAnswerIndex(answerIndex)
        setSelectedScore(nextAnswer.score)
        setComment(nextAnswer.comment)
    }

    function showPreviousAnswer() {
        showAnswer(currentAnswerIndex - 1)
    }

    function showNextAnswer() {
        showAnswer(currentAnswerIndex + 1)
    }

    function saveGrade(score: number, savedComment: string) {
        setAnswers((currentAnswers) => {
            return currentAnswers.map((answer, answerIndex) => {
                if (answerIndex !== currentAnswerIndex) {
                    return answer
                }

                return {
                    ...answer,
                    reviewed: true,
                    score,
                    comment: savedComment,
                }
            })
        })
    }

    function handleAcceptSuggestion() {
        if (!currentAnswer.suggestion) {
            return
        }

        const suggestedScore = currentAnswer.suggestion.score

        setSelectedScore(suggestedScore)
        saveGrade(suggestedScore, comment)
    }

    function handleSaveScore() {
        if (selectedScore === null) {
            return
        }

        saveGrade(selectedScore, comment)
    }

    return (
        <>
            <ExamHeader
                exam={exam}
                active="grading"
            />

            <div className="short-answer-review-layout">
                <div className="short-answer-review-layout__main">
                    <ShortAnswerQuestionPanel answer={currentAnswer} />

                    <StudentAnswerPanel
                        answer={currentAnswer}
                        answerNumber={currentAnswerIndex + 1}
                        totalAnswers={overview.totalShortAnswerCount}
                        reviewedAnswers={reviewedAnswerCount}
                        isFirstAnswer={isFirstAnswer}
                        isLastAnswer={isLastAnswer}
                        onPrevious={showPreviousAnswer}
                        onNext={showNextAnswer}
                    />
                </div>

                <aside className="short-answer-review-layout__sidebar">
                    <GradingSuggestionPanel
                        suggestion={currentAnswer.suggestion}
                        maxPoints={currentAnswer.maxPoints}
                        onAccept={handleAcceptSuggestion}
                    />

                    <ScoreOverridePanel
                        maxPoints={currentAnswer.maxPoints}
                        score={selectedScore}
                        comment={comment}
                        onScoreChange={setSelectedScore}
                        onCommentChange={setComment}
                        onSave={handleSaveScore}
                    />
                </aside>
            </div>
        </>
    )
}
