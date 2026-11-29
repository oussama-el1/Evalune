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

export interface GradingSuggestion {
    score: number
    confidence: number
    explanation: string
}

export interface ShortAnswerReview {
    id: string
    examId: string
    questionNumber: number
    questionText: string
    referenceAnswer: string
    maxPoints: number
    studentName: string
    studentAnswer: string
    reviewed: boolean
    score: number | null
    comment: string
    suggestion: GradingSuggestion | null
}

export interface SimilarAnswerStudent {
    studentId: string
    studentName: string
    submittedAt: string
    answerText: string
}

export interface SimilarAnswerCase {
    id: string
    examId: string
    questionNumber: number
    similarityPercentage: number
    firstStudent: SimilarAnswerStudent
    secondStudent: SimilarAnswerStudent
}

export interface ChoiceAnswerDistribution {
    optionId: string
    optionText: string
    chosenPercentage: number
    isAnswerKey: boolean
}

export interface ChoiceQuestionAnalysis {
    id: string
    examId: string
    questionNumber: number
    questionText: string
    correctRate: number
    suggestedOptionId: string | null
    answerDistribution: ChoiceAnswerDistribution[]
}
