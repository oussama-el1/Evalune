import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Panel } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { LinkButton } from '@/components/LinkButton'
import { ChoiceQuestionsPanel } from '../components/ChoiceQuestionsPanel'
import { ShortAnswersPanel } from '../components/ShortAnswersPanel'
import { getGradingOverview } from '../grading-api'
import type { GradingOverviewResponse } from '../grading-types'
import '../styles/grading.css'

export function GradingOverviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const [overview, setOverview] = useState<GradingOverviewResponse | null>(null)
    const [error, setError] = useState(false)

    useEffect(() => {
        if (!examId) return
        let cancelled = false
        getGradingOverview(examId).then((data) => {
            if (!cancelled) setOverview(data)
        }).catch(() => {
            if (!cancelled) setError(true)
        })
        return () => { cancelled = true }
    }, [examId])

    if (error) return <p role="alert">Could not load this exam's grading summary.</p>
    if (!overview) return <p>Loading grading summary...</p>

    return (
        <>
            <ExamHeader exam={overview.exam} active="grading" />
            <div className="grading-overview-grid">
                <Panel title="Submissions">
                    <p>{overview.submittedCount} of {overview.studentCount} invited students have submitted.</p>
                </Panel>
                <Panel title="Automatic grading">
                    <p>{overview.autoGradedQuestionCount} of {overview.totalQuestionCount} questions are QCM, scored automatically when each student submits.</p>
                    <div className="mt-4">
                        <LinkButton to={`/teacher/exams/${overview.exam.id}/grading/qcm`} size="sm">
                            Review QCM scores
                        </LinkButton>
                    </div>
                </Panel>
                <ChoiceQuestionsPanel examId={overview.exam.id} issue={overview.choiceQuestionIssue} />
                {overview.shortAnswerQuestionCount > 0 && (
                    <ShortAnswersPanel
                        examId={overview.exam.id}
                        questionCount={overview.shortAnswerQuestionCount}
                        totalAnswerCount={overview.shortAnswerCount}
                        reviewedAnswerCount={overview.reviewedShortAnswerCount}
                        pendingSuggestionCount={overview.pendingSuggestionCount}
                        failedSuggestionCount={overview.failedSuggestionCount}
                        aiSuggestionsAvailable={overview.aiAvailable}
                        similarAnswerCount={overview.similarAnswerCount}
                    />
                )}
            </div>
        </>
    )
}
