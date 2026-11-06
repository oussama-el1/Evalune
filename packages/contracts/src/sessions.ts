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
