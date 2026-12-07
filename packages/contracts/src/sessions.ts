import type { ExamType, ExamStatus, QuestionOption, QuestionType } from './exams'

// Attempts and the live exam (Member 2). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const AttemptStatus = {
  invited: 'invited',
  ready: 'ready',
  in_progress: 'in_progress',
  disconnected: 'disconnected',
  locked: 'locked',
  submitted: 'submitted',
  flagged: 'flagged',
  graded: 'graded',
} as const
export type AttemptStatus = (typeof AttemptStatus)[keyof typeof AttemptStatus]

export const SubmitReason = {
  student: 'student',
  time_up: 'time_up',
  teacher: 'teacher',
  violation_rule: 'violation_rule',
  session_ended: 'session_ended',
} as const
export type SubmitReason = (typeof SubmitReason)[keyof typeof SubmitReason]

export interface LiveSessionResponse {
  examId: string
  title: string
  status: ExamStatus
  windowStartsAt: string | null
  windowEndsAt: string | null
  serverTime: string
  canMonitor: boolean
  canInitialize: boolean
}

export interface AttemptGateState {
  systemPassed: boolean
  locationPassed: boolean
  rulesAccepted: boolean
  ready: boolean
}

export interface PrepareAttemptResponse {
  attemptId: string
  examId: string
  status: AttemptStatus
  gates: AttemptGateState
  rulesAcceptedAt: string | null
  serverTime: string
}

/** The acceptance endpoint returns the same authoritative lobby state as preparation. */
export type AcceptExamRulesResponse = PrepareAttemptResponse

export interface AssignedQuestionResponse {
  examQuestionId: string
  /** The stable Question id used by the answer API; content comes from ExamQuestion.frozen. */
  questionId: string
  position: number
  optionOrder: string[]
  type: QuestionType
  text: string
  options: QuestionOption[]
  points: number
  imageUrl: string | null
}

export interface StartAttemptResponse {
  attemptId: string
  examId: string
  status: AttemptStatus
  startedAt: string
  endsAt: string
  serverTime: string
}

/** One persisted answer; absence from the array means this Question has no saved answer. */
export interface SavedAttemptAnswerResponse {
  questionId: string
  selectedOptionIds: string[]
  text: string | null
  version: number
  savedAt: string
}

/**
 * Version 1 creates an answer; each later change sends the previous version plus one.
 * Short Answer text must be nonblank, contain no NUL, and use at most 10,000 Unicode
 * code points. The server preserves the text as supplied. Null clears the answer.
 */
export type SaveAttemptAnswerRequest = {
  version: number
} & (
  | { selectedOptionIds: string[]; text?: never }
  | { text: string | null; selectedOptionIds?: never }
)

/** The server receipt used by HTTP autosave and future socket acknowledgments. */
export interface SaveAttemptAnswerResponse {
  questionId: string
  version: number
  savedAt: string
}

export interface SubmitAttemptResponse {
  attemptId: string
  examId: string
  status: 'submitted' | 'flagged' | 'graded'
  submittedAt: string
  submitReason: SubmitReason
  serverTime: string
}

export interface RecoverAttemptResponse {
  attemptId: string
  examId: string
  /** Exam type for applying the on-site policy after protected Recovery. */
  examType?: ExamType
  /** Latest persisted active Location batch, present only when an on-site protected read finds one. */
  locationRecheckedAt?: string
  status: AttemptStatus
  serverTime: string
  startedAt: string | null
  endsAt: string | null
  submittedAt: string | null
  submitReason: SubmitReason | null
  lockReason: string | null
  /** Empty without ownership, before start, while locked, and after the deadline or submission. */
  questions: AssignedQuestionResponse[]
  /** Empty on metadata-only discovery. */
  answers: SavedAttemptAnswerResponse[]
}

/** The HTTP response identifies whether the server admitted a protected read. */
export type RecoverAttemptHttpResponse = RecoverAttemptResponse & {
  contentAccess: 'metadata' | 'protected'
  admittedAt?: string
}

/** The current socket lease credential also authorizes protected Attempt HTTP operations. */
export const EXAM_CONNECTION_HEADER = 'x-exam-connection'

/** Exam socket supervision uses HTTP Recovery for content and Answer reconciliation. */
export type ExamConnectionAck =
  | { ok: true; attemptId: string; status: AttemptStatus; serverTime: string; resumeToken: string; endsAt?: string }
  | { ok: false; code: 'SECOND_SESSION' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'CONFLICT' | 'INVALID_MESSAGE' | 'UNAVAILABLE' }

export interface ExamClientEvents {
  'exam:join': (message: { attemptId: string; resumeToken?: string }, ack: (reply: ExamConnectionAck) => void) => void
  heartbeat: (message: { attemptId: string }, ack: (reply: ExamConnectionAck) => void) => void
}

export interface LiveSessionResponse {
  examId: string
  title: string
  status: import('./exams').ExamStatus
  windowStartsAt: string | null
  windowEndsAt: string | null
  serverTime: string
  canMonitor: boolean
  canInitialize: boolean
}

export interface LiveMonitorAttempt {
  attemptId: string
  studentName: string
  /** A signed link to the student's avatar (valid 10 to 20 minutes), or null. */
  studentAvatarUrl: string | null
  status: AttemptStatus
  answeredCount: number
  questionCount: number
  endsAt: string | null
  violationCount: number
  admitted?: boolean
  latestAlert: {
    type: import('./integrity').IntegrityEventType
    severity: import('./integrity').IntegritySeverity
    occurredAt: string
  } | null
}

export interface LiveMonitorPage {
  session: LiveSessionResponse
  attempts: LiveMonitorAttempt[]
  total: number
  counts: Partial<Record<AttemptStatus, number>>
  alerted: number
}

/** One integrity event in the live monitor's student drawer. */
export interface LiveAttemptEvent {
  id: string
  type: import('./integrity').IntegrityEventType
  severity: import('./integrity').IntegritySeverity
  occurredAt: string
  durationMs: number | null
  countsAsViolation: boolean
}

/** `GET /exams/{examId}/live-session/attempts/{attemptId}/events`: the latest 100 events, oldest first. */
export interface LiveAttemptEvents {
  attemptId: string
  events: LiveAttemptEvent[]
}

export interface MonitorClientEvents {
  'monitor:subscribe': (message: { examId: string }, ack: (reply: { ok: boolean }) => void) => void
}

export const TeacherAttemptAction = {
  message: 'message',
  'add-time': 'add-time',
  lock: 'lock',
  unlock: 'unlock',
  'force-submit': 'force-submit',
  admit: 'admit',
} as const
export type TeacherAttemptAction = keyof typeof TeacherAttemptAction

export const MAX_TEACHER_MESSAGE_LENGTH = 1000
export const MAX_TEACHER_REASON_LENGTH = 500
export const MAX_TEACHER_EXTENSION_SECONDS = 3600

export type TeacherAttemptCommand =
  | { action: 'message'; message: string }
  | { action: 'add-time'; seconds: number }
  | { action: 'lock' | 'unlock' | 'admit'; reason: string }
  | { action: 'force-submit'; confirm: true }

export interface TeacherInterventionReceipt {
  affected: number
  serverTime: string
}
