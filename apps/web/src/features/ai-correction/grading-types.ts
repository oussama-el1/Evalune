import type {
    ExamStatus,
    ExamType,
    IntegrityEventType,
} from '@evalune/contracts'

export interface GradingExamSummary {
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
    pendingReviewCount: number
}

export interface ChoiceQuestionIssue {
    questionId: string
    questionNumber: number
    message: string
}

export interface GradingIntegrityCasePreview {
    id: string
    studentName: string
    eventType: IntegrityEventType
}

export interface GradingOverviewSummary {
    examId: string
    autoGradedQuestionCount: number
    totalQuestionCount: number
    totalShortAnswerCount: number
    reviewedShortAnswerCount: number
    shortAnswerQuestionNumbers: number[]
    similarAnswerCount: number
    aiSuggestionsAvailable: boolean
    integrityCaseCount: number
    integrityCases: GradingIntegrityCasePreview[]
    choiceQuestionIssue: ChoiceQuestionIssue | null
}

