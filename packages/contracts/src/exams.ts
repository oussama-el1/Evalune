// Questions and exams (Member 2). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).
import type { PageMeta } from './admin'
import type { AttemptStatus } from './sessions'

export const QuestionType = {
  qcm_single: 'qcm_single',
  qcm_multiple: 'qcm_multiple',
  short: 'short',
} as const
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType]

export const Difficulty = {
  easy: 'easy',
  medium: 'medium',
  hard: 'hard',
} as const
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty]

/** One answer choice. The id stays stable while its text is edited or options are reordered. */
export interface QuestionOption {
  id: string
  text: string
}

export interface QuestionMetadata {
  text: string
  points: number
  tags: string[]
  difficulty: Difficulty
  imageFileId: string | null
}

/** Canonical content stored for a single-answer QCM. */
export interface SingleChoiceQuestionContent {
  type: typeof QuestionType.qcm_single
  options: QuestionOption[]
  correctOptionIds: [string]
  partialCredit: false
  referenceAnswer: null
  gradingNotes: null
}

/** Canonical content stored for a multiple-answer QCM. */
export interface MultipleChoiceQuestionContent {
  type: typeof QuestionType.qcm_multiple
  options: QuestionOption[]
  correctOptionIds: [string, ...string[]]
  partialCredit: boolean
  referenceAnswer: null
  gradingNotes: null
}

/** Canonical content stored for a short-answer question. */
export interface ShortAnswerQuestionContent {
  type: typeof QuestionType.short
  options: []
  correctOptionIds: []
  partialCredit: false
  referenceAnswer: string
  gradingNotes: string | null
}

export type QuestionContent =
  | SingleChoiceQuestionContent
  | MultipleChoiceQuestionContent
  | ShortAnswerQuestionContent

/** A complete, validated question before database-owned fields are added. */
export type QuestionInput = QuestionMetadata & QuestionContent

interface CreateQuestionMetadata {
  text: string
  points?: number
  tags?: string[]
  difficulty?: Difficulty
  imageFileId?: string | null
}

export type CreateQuestionRequest = CreateQuestionMetadata & (
  | {
      type: typeof QuestionType.qcm_single
      options: QuestionOption[]
      correctOptionIds: [string]
      partialCredit?: false
    }
  | {
      type: typeof QuestionType.qcm_multiple
      options: QuestionOption[]
      correctOptionIds: [string, ...string[]]
      partialCredit?: boolean
    }
  | {
      type: typeof QuestionType.short
      referenceAnswer: string
      gradingNotes?: string | null
    }
)

/**
 * PATCH fields are optional because their validity depends on the stored question. The API merges
 * these fields with that question, then validates the complete QuestionInput. Explicit null is
 * supported only by nullable Prisma fields.
 */
export interface UpdateQuestionRequest {
  type?: QuestionType
  text?: string
  options?: QuestionOption[]
  correctOptionIds?: string[]
  partialCredit?: boolean
  referenceAnswer?: string | null
  gradingNotes?: string | null
  points?: number
  tags?: string[]
  difficulty?: Difficulty
  imageFileId?: string | null
}

/** Owner view. The image id is a reference resolved through the Files module. */
export type QuestionResponse = QuestionInput & {
  id: string
  organizationId: string
  ownerId: string
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export type QuestionBankSortField = 'createdAt' | 'updatedAt' | 'text' | 'points'
export type QuestionBankSortDirection = 'asc' | 'desc'

/** Optional search inputs before the API applies defaults. Send each tag as a repeated `tags` key. */
export interface QuestionBankQuery {
  q?: string
  type?: QuestionType
  difficulty?: Difficulty
  tags?: string[]
  sortBy?: QuestionBankSortField
  sortDir?: QuestionBankSortDirection
  page?: number
  pageSize?: number
}

/** Explicit listing projection without answer content or internal ownership and archival fields. */
export interface QuestionBankSummary extends QuestionMetadata {
  id: string
  organizationId: string
  type: QuestionType
  createdAt: string
  updatedAt: string
}

export interface QuestionBankResponse {
  items: QuestionBankSummary[]
  meta: PageMeta
}

export interface QuestionTagDiscoveryQuery {
  q?: string
  limit?: number
  cursor?: string
}

export interface QuestionTagDiscoveryResponse {
  items: string[]
  nextCursor: string | null
}

/** Complete ordered replacement of the questions selected for one draft exam. */
export interface ReplaceExamQuestionsRequest {
  /** Array order becomes the persisted exam-question order; an empty draft selection is valid. */
  questionIds: string[]
}

/** The persisted ordered selection after replacement. */
export interface ExamQuestionSelectionResponse {
  examId: string
  /** Question ids in persisted ExamQuestion.position order. */
  questionIds: string[]
  /** ISO timestamp representing the parent Exam's optimistic-concurrency token. */
  updatedAt: string
}

export const ExamType = {
  remote: 'remote',
  on_site: 'on_site',
} as const
export type ExamType = (typeof ExamType)[keyof typeof ExamType]

export interface CreateDraftExamRequest {
  title: string
  description?: string | null
  group?: string | null
  type?: ExamType
}

export interface CreateDraftExamResponse {
  id: string
  organizationId: string
  title: string
  description: string | null
  group: string | null
  type: ExamType
  status: 'draft'
  updatedAt: string
}

export const ExamStatus = {
  draft: 'draft',
  published: 'published',
  open: 'open',
  closed: 'closed',
  in_review: 'in_review',
  results_published: 'results_published',
  cancelled: 'cancelled',
} as const
export type ExamStatus = (typeof ExamStatus)[keyof typeof ExamStatus]

/** Publication creates one stable public link; retries report the current lifecycle state. */
export interface PublishExamResponse {
  examId: string
  status: Exclude<ExamStatus, 'draft' | 'cancelled'>
  code: string
  url: string
  publishedAt: string
  updatedAt: string
}

export const TeacherExamSort = {
  newest: 'newest',
  title: 'title',
} as const
export type TeacherExamSort = (typeof TeacherExamSort)[keyof typeof TeacherExamSort]

export interface TeacherExamListQuery {
  q?: string
  status?: ExamStatus
  type?: ExamType
  sort?: TeacherExamSort
  page?: number
  pageSize?: number
}

export interface TeacherExamListItem {
  id: string
  title: string
  group: string | null
  status: ExamStatus
  type: ExamType
  windowStartsAt: string | null
  owner: {
    id: string
    name: string
  }
  questionCount: number
  submittedAttemptCount: number
  eligibleInvitationCount: number
}

export interface TeacherExamListResponse {
  items: TeacherExamListItem[]
  meta: PageMeta
}

export const ResultsVisibility = {
  score_only: 'score_only',
  score_and_corrections: 'score_and_corrections',
} as const
export type ResultsVisibility = (typeof ResultsVisibility)[keyof typeof ResultsVisibility]

export interface PatchDraftExamRequest {
  title?: string
  description?: string | null
  group?: string | null
  type?: ExamType
  windowStartsAt?: string | null
  windowEndsAt?: string | null
  durationMinutes?: number | null
  lateJoinMinutes?: number | null
  shuffleQuestions?: boolean
  shuffleOptions?: boolean
  drawCount?: number | null
  resultsVisibility?: ResultsVisibility
}

export interface PatchDraftExamResponse extends CreateDraftExamResponse {
  windowStartsAt: string | null
  windowEndsAt: string | null
  durationMinutes: number | null
  lateJoinMinutes: number | null
  shuffleQuestions: boolean
  shuffleOptions: boolean
  drawCount: number | null
  resultsVisibility: ResultsVisibility
}

/** One frozen question as the owner sees it on the overview: never options or answers. */
export interface PublishedExamQuestionSummary {
  position: number
  type: QuestionType
  text: string
  points: number
}

/** Owner-only overview after publication; no answer content or invitation details. */
export interface PublishedExamOverviewResponse extends Omit<PatchDraftExamResponse, 'status'> {
  status: Exclude<ExamStatus, 'draft'>
  code: string
  url: string
  publishedAt: string
  questionCount: number
  questions: PublishedExamQuestionSummary[]
  totalPoints: number
  invitedCount: number
  submittedCount: number
}

/** My place in an exam shown on my dashboard: joined, or still waiting for the teacher's approval. */
export type StudentExamAccess = 'joined' | 'pending_approval'

export interface StudentExamAttempt {
  id: string
  status: AttemptStatus
  endsAt: string | null
  /** Whether the personal deadline had passed when the server read the listing. */
  deadlineReached: boolean
}

/** One exam on the student's dashboard (US-21). */
export type StudentExamEntry = 'before_lobby' | 'lobby' | 'start' | 'closed' | 'unavailable'

export interface StudentExam {
  id: string
  title: string
  organizationName: string
  teacherName: string
  type: ExamType
  status: Exclude<ExamStatus, 'draft'>
  lobbyOpensAt: string
  entryAvailability: StudentExamEntry
  windowStartsAt: string
  windowEndsAt: string
  durationMinutes: number
  /** The questions each student gets: the pool size when the exam draws from a pool. */
  questionCount: number
  myStatus: StudentExamAccess
  myAttempt: StudentExamAttempt | null
  cancelReason: string | null
}

/** `GET /students/me/exams`, sorted by `windowStartsAt`, earliest first. */
export interface StudentExamList {
  serverTime: string
  exams: StudentExam[]
}
