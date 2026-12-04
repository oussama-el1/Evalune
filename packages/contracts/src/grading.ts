// Grading and results (Member 3). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).
import type { ExamStatus, ExamType } from './exams'

export const AiSuggestionStatus = {
  pending: 'pending',
  ready: 'ready',
  failed: 'failed',
} as const
export type AiSuggestionStatus = (typeof AiSuggestionStatus)[keyof typeof AiSuggestionStatus]

export const SimilarityStatus = {
  open: 'open',
  dismissed: 'dismissed',
  escalated: 'escalated',
} as const
export type SimilarityStatus = (typeof SimilarityStatus)[keyof typeof SimilarityStatus]

// ---- US-34: automatic QCM grading (docs/api/openapi.yaml, search US-34) ----

/** The exam fields every grading screen shows in its header. */
export interface GradingExamHeader {
  id: string
  organizationId: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  windowStartsAt: string | null
  windowEndsAt: string | null
}

/** A choice question where most students picked the same option outside the key. */
export interface GradingChoiceQuestionIssue {
  questionId: string
  questionNumber: number
  message: string
}

/** GET /exams/{examId}/grading */
export interface GradingOverviewResponse {
  exam: GradingExamHeader
  submittedCount: number
  studentCount: number
  /** Choice questions: scored automatically when the student submits. */
  autoGradedQuestionCount: number
  totalQuestionCount: number
  choiceQuestionIssue: GradingChoiceQuestionIssue | null
}

export interface QcmAnswerDistribution {
  optionId: string
  optionText: string
  /** Share of submitted attempts that picked this option, 0 to 100. */
  chosenPercentage: number
  isAnswerKey: boolean
}

export interface QcmQuestionSummary {
  /** The bank question id; the PATCH /questions/{questionId}/answer-key target. */
  id: string
  examId: string
  /** 1-based, in exam order. */
  questionNumber: number
  questionText: string
  type: 'qcm_single' | 'qcm_multiple'
  points: number
  partialCredit: boolean
  /** Submitted attempts, answered or not. */
  submittedCount: number
  /** Share of submitted attempts with full points, 0 to 100. */
  correctRate: number
  /** Mean final score over submitted attempts (a missing answer counts as 0). */
  averageScore: number
  /** The option outside the key that most students picked, when it looks like a wrong key. */
  suggestedOptionId: string | null
  answerDistribution: QcmAnswerDistribution[]
}

/** GET /exams/{examId}/grading/qcm */
export interface QcmSummaryResponse {
  exam: GradingExamHeader
  questions: QcmQuestionSummary[]
}

/** PATCH /questions/{questionId}/answer-key */
export interface CorrectAnswerKeyRequest {
  examId: string
  correctOptionIds: string[]
  /** 3 to 1000 characters; kept in the audit log (G3). */
  reason: string
}

/** PATCH /questions/{questionId}/answer-key and POST /exams/{examId}/grading/qcm/regrade */
export interface RegradeQcmResponse {
  regradedCount: number
}
