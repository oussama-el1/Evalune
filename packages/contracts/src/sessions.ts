import type { ExamStatus } from './exams'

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
  position: number
  optionOrder: string[]
}

export interface StartAttemptResponse {
  attemptId: string
  examId: string
  status: AttemptStatus
  startedAt: string
  endsAt: string
  serverTime: string
  questions: AssignedQuestionResponse[]
}
