import { Navigate, useParams } from 'react-router'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { AnalyticsExportPanel } from '../components/AnalyticsExportPanel'
import { AnalyticsSummary } from '../components/AnalyticsSummary'
import { AverageByQuizChart } from '../components/AverageByQuizChart'
import { HardestQuestionsTable } from '../components/HardestQuestionsTable'
import { analyticsDetailByExamId, analyticsExamById} from '../analytics-mock-data'
import '../styles/analytics.css'

export function ExamAnalyticsPage() {
    const { examId } = useParams<{ examId: string }>()
    const exam = examId ? analyticsExamById[examId] : undefined
    const analytics = examId ? analyticsDetailByExamId[examId] : undefined

    if (!exam || !analytics) {
        return <Navigate to="/teacher/analytics" replace />
    }

    return (
        <>
            <ExamHeader
                exam={exam}
                active="analytics"
            />

            <AnalyticsSummary analytics={analytics} />

            <div className="exam-analytics-layout">
                <div className="exam-analytics-layout__main">
                    <AverageByQuizChart points={analytics.averageByQuiz} />

                    <HardestQuestionsTable
                        questions={analytics.hardestQuestions}
                    />
                </div>

                <aside className="exam-analytics-layout__sidebar">
                    <AnalyticsExportPanel examId={exam.id} />
                </aside>
            </div>
        </>
    )
}
