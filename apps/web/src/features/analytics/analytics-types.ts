import type { ExamStatus, ExamType } from '@evalune/contracts'

export interface AnalyticsExamSummary {
    id: string
    title: string
    status: ExamStatus
    type: ExamType
    code: string | null
    windowStartsAt: string | null
    windowEndsAt: string | null
    scheduledDate: string
    submittedCount: number
    studentCount: number
    averageScore: number
    maximumScore: number
    passRate: number
}

export interface QuizAveragePoint {
    label: string
    examAverage: number
    departmentAverage: number
}

export interface HardestQuestionMetric {
    questionNumber: number
    questionText: string
    correctRate: number
    discrimination: number
}

export interface AnalyticsExamDetail {
    examId: string
    averageScore: number
    maximumScore: number
    medianScore: number
    passRate: number
    passRateDelta: number
    averageTimeMinutes: number
    averageByQuiz: QuizAveragePoint[]
    hardestQuestions: HardestQuestionMetric[]
}

export type AnalyticsExportFormat = 'PDF' | 'CSV'

export type AnalyticsExportStatus = 'idle' | 'preparing' | 'ready' | 'failed'
