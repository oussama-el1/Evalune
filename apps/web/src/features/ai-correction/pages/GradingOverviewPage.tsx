import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { ChoiceQuestionsPanel } from '../components/ChoiceQuestionsPanel'
import { GradingNextPanel } from '../components/GradingNextPanel'
import { GradingSummary } from '../components/GradingSummary'
import { IntegrityPanel } from '../components/IntegrityPanel'
import { ShortAnswersPanel } from '../components/ShortAnswersPanel'
import { getGradingOverview } from '../grading-api'
import type { GradingOverviewResponse } from '../grading-types'
import '../styles/grading.css'

/**
 * TeacherGradingOverview: the four numbers, then choice questions, short answers, integrity and the next step,
 * as in the design.
 */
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

    const canPublish =
        overview.reviewedShortAnswerCount === overview.shortAnswerCount && overview.integrityCaseCount === 0

    return (
        <>
            <ExamHeader exam={overview.exam} active="grading" />
            <GradingSummary
                submittedCount={overview.submittedCount}
                studentCount={overview.studentCount}
                autoGradedQuestionCount={overview.autoGradedQuestionCount}
                totalQuestionCount={overview.totalQuestionCount}
                shortAnswerCount={overview.shortAnswerCount}
                reviewedShortAnswerCount={overview.reviewedShortAnswerCount}
                integrityCaseCount={overview.integrityCaseCount}
            />
            <OverviewGrid>
                <ChoiceQuestionsPanel examId={overview.exam.id} issue={overview.choiceQuestionIssue} />
                <ShortAnswersPanel
                    examId={overview.exam.id}
                    questionNumbers={overview.shortAnswerQuestionNumbers}
                    totalAnswerCount={overview.shortAnswerCount}
                    reviewedAnswerCount={overview.reviewedShortAnswerCount}
                    pendingSuggestionCount={overview.pendingSuggestionCount}
                    failedSuggestionCount={overview.failedSuggestionCount}
                    aiSuggestionsAvailable={overview.aiAvailable}
                    similarAnswerCount={overview.similarAnswerCount}
                />
                <IntegrityPanel examId={overview.exam.id} cases={overview.integrityCases} />
                <GradingNextPanel examId={overview.exam.id} canPublish={canPublish} />
            </OverviewGrid>
        </>
    )
}

/** Wide screens: the page fits the window and the integrity list scrolls inside its panel. */
function OverviewGrid({ children }: { children: ReactNode }) {
    const grid = useFitToWindow<HTMLDivElement>({ minHeight: 420 })
    return <div ref={grid} className="grading-overview-grid">{children}</div>
}
