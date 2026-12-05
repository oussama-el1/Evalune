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
  // ---- US-35: short answers ----
  shortAnswerQuestionCount: number
  /** Submitted short answers (one per student and short question). */
  shortAnswerCount: number
  /** Short answers whose score a teacher confirmed. */
  reviewedShortAnswerCount: number
  /** Short answers still waiting for an AI suggestion. */
  pendingSuggestionCount: number
  /** Short answers whose AI suggestion failed; the teacher grades them by hand. */
  failedSuggestionCount: number
  /** False when the AI service answers 503 or can't be reached ("AI down"). */
  aiAvailable: boolean
  // ---- US-36 ----
  /** Similar-answer pairs still waiting for a decision. */
  similarAnswerCount: number
  /** Exam question numbers (1-based) of the short questions, for "Q3 and Q8". */
  shortAnswerQuestionNumbers: number[]
  // ---- Integrity panel of the design (read from Member 4's open cases) ----
  /** Open integrity cases: decisions needed before publishing (US-38 blocks on them). */
  integrityCaseCount: number
  integrityCases: GradingIntegrityCasePreview[]
}

/** One open integrity case on the grading overview. */
export interface GradingIntegrityCasePreview {
  id: string
  attemptId: string
  studentName: string
  /** `SIMILAR_ANSWERS` for a case opened from a similarity pair, else the latest violation code, or null. */
  label: string | null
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
  /** Submitted attempts that received this question (with drawCount, not every student does), answered or not. */
  submittedCount: number
  /** Share of those attempts with full points, 0 to 100. */
  correctRate: number
  /** Mean final score over those attempts (a missing answer counts as 0). */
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

// ---- US-35: short answers reviewed with AI suggestions (docs/api/openapi.yaml, search US-35) ----

/** A suggestion below this confidence is highlighted so the teacher checks it first (features.md). */
export const LOW_CONFIDENCE_THRESHOLD = 0.6

export type ShortAnswerReviewFilter = 'to_review' | 'reviewed' | 'all'

/** GET /exams/{examId}/grading/short-answers query. */
export interface ShortAnswerQueueQuery {
  questionId?: string
  status?: ShortAnswerReviewFilter
  offset?: number
  /** 1 to 100, default 25. */
  limit?: number
}

export interface GradingStudent {
  id: string
  name: string
}

/** The AI's suggestion for one short answer. The teacher always decides (G9). */
export interface AiSuggestion {
  status: AiSuggestionStatus
  /** Set when status is `ready`. */
  score: number | null
  /** The one-line reason when `ready`; why it failed when `failed`. */
  reason: string | null
  /** 0 to 1, the model's own estimate. Set when `ready`. */
  confidence: number | null
}

export interface ShortAnswerQueueItem {
  answerId: string
  questionId: string
  questionNumber: number
  student: GradingStudent
  maxScore: number
  aiStatus: AiSuggestionStatus
  aiScore: number | null
  aiConfidence: number | null
  lowConfidence: boolean
  finalScore: number | null
  confirmedAt: string | null
}

/** GET /exams/{examId}/grading/short-answers */
export interface ShortAnswerQueueResponse {
  exam: GradingExamHeader
  aiAvailable: boolean
  /** Items matching the filter, before paging. */
  total: number
  /** Short answers of the exam (all questions) and how many are confirmed. */
  shortAnswerCount: number
  reviewedCount: number
  /** Not yet confirmed first, then lowest confidence, then exam order. */
  items: ShortAnswerQueueItem[]
}

/** GET /answers/{answerId}/grading, and the result of POST suggestion and PUT final-grade. */
export interface ShortAnswerGradingResponse {
  answerId: string
  exam: GradingExamHeader
  question: {
    id: string
    number: number
    text: string
    referenceAnswer: string | null
    gradingNotes: string | null
    points: number
  }
  student: GradingStudent
  answerText: string
  suggestion: AiSuggestion
  finalScore: number | null
  comment: string | null
  confirmedBy: GradingStudent | null
  confirmedAt: string | null
  aiAvailable: boolean
}

/** PUT /answers/{answerId}/final-grade. Accepting the suggestion sends its score. */
export interface SetFinalGradeRequest {
  /** 0 to the question's points, at most 2 decimals. */
  score: number
  /** Up to 2000 characters, shown to the student with the result. Empty or missing clears it. */
  comment?: string | null
}

/**
 * POST /answers/{answerId}/suggestion with `Accept: text/event-stream`: the events the browser receives.
 * `delta` pieces of the reason, then `done` with the saved grading, or `error` (the suggestion is `failed`).
 */
export type SuggestionStreamEvent =
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: ShortAnswerGradingResponse }
  | { event: 'error'; data: { code: string; message: string } }

// ---- US-36: similar answers between students (docs/api/openapi.yaml, search US-36; decision G10) ----

/** A pair is stored when the AI's combined score is at least this (0.7 × meaning + 0.3 × wording). */
export const SIMILARITY_THRESHOLD = 0.8

/**
 * The last similarity check of an exam. `not_checked`: never run, or its record expired;
 * `running`: queued or in progress; `failed`: the AI was unavailable (the pairs already found are kept).
 */
export type SimilarityCheckStatus = 'not_checked' | 'running' | 'done' | 'failed'

export interface SimilarityCheckState {
  status: SimilarityCheckStatus
  requestedAt: string | null
  finishedAt: string | null
  /** Why the last check failed; null otherwise. */
  reason: string | null
  /** Pairs at or above the threshold found by the last finished check. */
  pairCount: number | null
}

/** GET /exams/{examId}/similar-answers `status` filter; default `open`. */
export type SimilarAnswersStatusFilter = SimilarityStatus | 'all'

export interface SimilarAnswersQuery {
  status?: SimilarAnswersStatusFilter
}

/** One side of a pair. */
export interface SimilarAnswer {
  answerId: string
  attemptId: string
  student: GradingStudent
  submittedAt: string | null
  text: string
}

/** Two short answers to the same question that look alike, shown side by side. */
export interface SimilarAnswerPair {
  id: string
  examId: string
  questionId: string
  questionNumber: number
  questionText: string
  /** 0 to 1. */
  score: number
  status: SimilarityStatus
  decidedAt: string | null
  answers: [SimilarAnswer, SimilarAnswer]
}

/** GET /exams/{examId}/similar-answers, and POST .../similar-answers/check */
export interface SimilarAnswersResponse {
  exam: GradingExamHeader
  aiAvailable: boolean
  /** The check runs, and pairs can be decided, only while the exam is Closed or In review. */
  canCheck: boolean
  check: SimilarityCheckState
  shortAnswerQuestionCount: number
  /** Pairs per status, whatever the filter. */
  counts: Record<SimilarityStatus, number>
  /** Matching the filter, highest score first. */
  pairs: SimilarAnswerPair[]
}

/** POST /similarity-pairs/{pairId}/dismiss and /escalate. The reason goes to the audit log (G3). */
export interface SimilarityDecisionRequest {
  /** 3 to 1000 characters when given. */
  reason?: string | null
}

/**
 * GradingService.listSimilarityForAttempt(attemptId): for Member 4's integrity report (US-37).
 * One item per pair that involves this attempt, seen from this attempt's side.
 */
export interface AttemptSimilarityItem {
  pairId: string
  examId: string
  questionId: string
  questionNumber: number
  score: number
  status: SimilarityStatus
  decidedAt: string | null
  ownAnswerId: string
  otherAnswerId: string
  otherAttemptId: string
  otherStudent: GradingStudent
}
