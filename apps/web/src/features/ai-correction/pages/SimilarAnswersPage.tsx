import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Notice, Panel } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { SimilarAnswerCaseCard } from '../components/SimilarAnswerCaseCard'
import { gradingExams, similarAnswerCasesByExamId } from '../grading-mock-data'
import type { SimilarAnswerCase } from '../grading-types'
import '../styles/grading.css'

export function SimilarAnswersPage() {
    const { examId } = useParams<{ examId: string }>()
    const initialCases = examId
        ? similarAnswerCasesByExamId[examId] ?? []
        : []
    const [similarityCases, setSimilarityCases] = useState<
        SimilarAnswerCase[]
    >(() => {
        return initialCases.map((similarityCase) => ({
            ...similarityCase,
        }))
    })

    const exam = gradingExams.find((gradingExam) => {
        return gradingExam.id === examId
    })

    if (!exam) {
        return <Navigate to="/teacher/grading" replace />
    }

    function dismissCase(caseId: string) {
        setSimilarityCases((currentCases) => {
            return currentCases.filter((similarityCase) => {
                return similarityCase.id !== caseId
            })
        })
    }

    return (
        <>
            <ExamHeader
                exam={exam}
                active="grading"
            />

            <div className="similar-answers-page">
                <Notice
                    tone="info"
                    title="Similarity is a signal, not proof"
                >
                    Short answers about the same concept naturally overlap.
                    Compare the wording and context before making a decision.
                </Notice>

                {similarityCases.length > 0 ? (
                    <div className="similar-answers-page__cases">
                        {similarityCases.map((similarityCase) => (
                            <SimilarAnswerCaseCard
                                key={similarityCase.id}
                                similarityCase={similarityCase}
                                onDismiss={dismissCase}
                            />
                        ))}
                    </div>
                ) : (
                    <Panel title="Similar answers">
                        <p className="grading-panel-message">
                            No similar-answer cases need review.
                        </p>
                    </Panel>
                )}
            </div>
        </>
    )
}
