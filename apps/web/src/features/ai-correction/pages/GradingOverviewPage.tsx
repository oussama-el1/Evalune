import { Navigate, useParams } from 'react-router'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { GradingSummary } from '../components/GradingSummary'
import { gradingExams, gradingOverviewByExamId } from '../grading-mock-data'
import { ChoiceQuestionsPanel } from '../components/ChoiceQuestionsPanel'
import { ShortAnswersPanel } from '../components/ShortAnswersPanel'
import { IntegrityPanel } from '../components/IntegrityPanel'
import { GradingNextPanel } from '../components/GradingNextPanel'
import '../styles/grading.css'

export function GradingOverviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const exam = gradingExams.find((gradingExam) => {
        return gradingExam.id === examId
    })
    const overview = exam
        ? gradingOverviewByExamId[exam.id]
        : undefined

    if (!exam || !overview) {
        return <Navigate to="/teacher/grading" replace />
    }
    return (
        <>
            <ExamHeader
                exam={exam}
                active='grading'
            />
            <GradingSummary
                summary={overview}
                submittedCount={exam.submittedCount}
                studentCount={exam.studentCount}
            />
            <div className="grading-overview-grid">
                <ChoiceQuestionsPanel
                    examId={exam.id}
                    issue={overview.choiceQuestionIssue}
                />

                <ShortAnswersPanel
                    examId={exam.id}
                    questionNumbers={overview.shortAnswerQuestionNumbers}
                    totalAnswerCount={overview.totalShortAnswerCount}
                    reviewedAnswerCount={overview.reviewedShortAnswerCount}
                    similarAnswerCount={overview.similarAnswerCount}
                    aiSuggestionsAvailable={overview.aiSuggestionsAvailable}
                />

                <IntegrityPanel
                    examId={exam.id}
                    cases={overview.integrityCases}
                />
                
                <GradingNextPanel
                    examId={exam.id}
                    summary={overview}
                />
            </div>
        </>
    )
}

