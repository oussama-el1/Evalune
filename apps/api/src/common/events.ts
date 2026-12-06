import type { IntegrityEventType, IntegritySeverity, SubmitReason } from '@evalune/contracts'

export const ATTEMPT_SUBMITTED = 'attempt.submitted'
export const INTEGRITY_ALERT = 'integrity.alert'

export interface AttemptSubmitted {
  attemptId: string
  examId: string
  studentId: string
  submittedAt: Date
  reason: SubmitReason
  answers: {
    answerId: string
    questionId: string
    selectedOptionIds: string[]
    text: string | null
  }[]
}

export interface IntegrityAlert {
  attemptId: string
  examId: string
  type: IntegrityEventType
  severity: IntegritySeverity
  occurredAt: Date
  violationCount: number
}

export const TEACHER_INTERVENTION = 'attempt.teacher-intervention'

export interface TeacherInterventionEvent {
  examId: string
  attemptIds: string[]
}
