// Integrity (Secure Exam Mode) (Member 4). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

import type { ExamStatus, ExamType } from './exams'
import type { AttemptStatus } from './sessions'
import type { PageMeta } from './admin'

export const SecurityLevel = {
  standard: 'standard',
  strict: 'strict',
  maximum: 'maximum',
} as const
export type SecurityLevel = (typeof SecurityLevel)[keyof typeof SecurityLevel]

export const ViolationRule = {
  warn_only: 'warn_only',
  lock_after: 'lock_after',
  auto_submit_after: 'auto_submit_after',
} as const
export type ViolationRule = (typeof ViolationRule)[keyof typeof ViolationRule]

export const IntegrityEventType = {
  FULLSCREEN_EXIT: 'FULLSCREEN_EXIT',
  TAB_HIDDEN: 'TAB_HIDDEN',
  WINDOW_BLUR: 'WINDOW_BLUR',
  COPY_ATTEMPT: 'COPY_ATTEMPT',
  PASTE_ATTEMPT: 'PASTE_ATTEMPT',
  CUT_ATTEMPT: 'CUT_ATTEMPT',
  CONTEXT_MENU: 'CONTEXT_MENU',
  SELECT_ATTEMPT: 'SELECT_ATTEMPT',
  PRINT_ATTEMPT: 'PRINT_ATTEMPT',
  SHORTCUT_BLOCKED: 'SHORTCUT_BLOCKED',
  SECOND_SCREEN: 'SECOND_SCREEN',
  WINDOW_TOO_SMALL: 'WINDOW_TOO_SMALL',
  SECOND_SESSION: 'SECOND_SESSION',
  DISCONNECTED: 'DISCONNECTED',
  RECONNECTED: 'RECONNECTED',
  OUT_OF_AREA: 'OUT_OF_AREA',
  SIMILAR_ANSWERS: 'SIMILAR_ANSWERS',
} as const
export type IntegrityEventType = (typeof IntegrityEventType)[keyof typeof IntegrityEventType]

export const IntegritySeverity = {
  info: 'info',
  low: 'low',
  medium: 'medium',
  high: 'high',
} as const
export type IntegritySeverity = (typeof IntegritySeverity)[keyof typeof IntegritySeverity]

export const IntegrityDecisionType = {
  accept: 'accept',
  penalty: 'penalty',
  cancel: 'cancel',
} as const
export type IntegrityDecisionType = (typeof IntegrityDecisionType)[keyof typeof IntegrityDecisionType]

export interface RecordIntegrityDecisionRequest {
  decision: IntegrityDecisionType
  penaltyPoints?: number
  comment?: string
}

export interface RecordedIntegrityDecision {
  decision: IntegrityDecisionType
  penaltyPoints: number | null
  comment: string
}

export type IntegrityDecisionUnavailableReason =
  | 'exam_not_in_review'
  | 'attempt_not_submitted'
  | 'organization_suspended'
  | 'results_published'
  | 'decision_already_recorded'

export interface TeacherIntegrityCase {
  id: string
  source: 'manual' | 'similarity'
  status: 'open' | 'resolved'
  escalatedToAdminAt: string | null
}

/** Another attempt of the same exam that shares an escalated similarity pair with this one. */
export interface TeacherIntegrityRelatedAttempt {
  attemptId: string
  studentName: string
  hasDecision: boolean
}

export interface TeacherIntegrityReport {
  cases: TeacherIntegrityCase[]
  /** Awaiting a decision first, then by student name and attempt id. */
  relatedAttempts: TeacherIntegrityRelatedAttempt[]
  exam: {
    id: string
    title: string
    organizationId: string
    status: ExamStatus
    type: ExamType
    code: string | null
    windowStartsAt: string | null
    windowEndsAt: string | null
  }
  student: { id: string; name: string }
  status: AttemptStatus
  violationCount: number
  timeline: {
    id: string
    occurredAt: string
    type: string
    severity: IntegritySeverity | null
    durationMs: number | null
    detail: string
    countsAsViolation?: boolean;

  }[]
  score: { total: number; max: number } | null
  policy: IntegrityPolicyDefaultsResponse
  decision: RecordedIntegrityDecision | null
  canRecordDecision: boolean
  decisionUnavailableReason: IntegrityDecisionUnavailableReason | null
}

export interface TeacherIntegrityExamSummary {
  id: string
  title: string
  status: ExamStatus
  type: ExamType
  alertCount: number
  affectedAttemptCount: number
}

export interface TeacherIntegrityAttemptSummary {
  attemptId: string
  student: TeacherIntegrityReport['student']
  status: AttemptStatus
  alertCount: number
  highestSeverity: IntegritySeverity | null
  decision: RecordedIntegrityDecision | null
}

export interface TeacherIntegrityIndexResponse {
  items: TeacherIntegrityExamSummary[]
  meta: PageMeta
}

export interface TeacherExamIntegrityResponse {
  exam: TeacherIntegrityReport['exam']
  items: TeacherIntegrityAttemptSummary[]
  meta: PageMeta
}

export const IntegrityCaseSource = {
  similarity: 'similarity',
  manual: 'manual',
} as const
export type IntegrityCaseSource = (typeof IntegrityCaseSource)[keyof typeof IntegrityCaseSource]

export const IntegrityCaseStatus = {
  open: 'open',
  resolved: 'resolved',
} as const
export type IntegrityCaseStatus = (typeof IntegrityCaseStatus)[keyof typeof IntegrityCaseStatus]

export interface IntegrityPolicyDefaultsResponse {
  examId: string
  securityLevel: SecurityLevel
  violationRule: ViolationRule
  violationThreshold: number | null
}

export interface IntegrityPolicyResponse extends IntegrityPolicyDefaultsResponse {
  id: string
  createdAt: string
  updatedAt: string
}

export type GetIntegrityPolicyResponse =
  | IntegrityPolicyDefaultsResponse
  | IntegrityPolicyResponse

export type SystemCheckType =
  | 'browser'
  | 'fullscreen'
  | 'screens';

export interface SystemCheckObservation
{
  check   : SystemCheckType
  passed  : boolean
}

export interface SystemCheckItem extends SystemCheckObservation // data stored in the database
{
  fix: string | null
}

export interface SystemCheckRequest // data sent by the client to the server
{
  results: SystemCheckObservation[]
}


export interface SystemCheckResponse {
  id: string
  attemptId: string
  passed: boolean
  results: SystemCheckItem[]
  createdAt: string
}

export interface SystemCheckPolicyResponse {
  examId: string
  requireChrome: boolean
  requireFullscreen: boolean
  requireSingleDisplay: boolean
}

export interface SystemCheckLobbyResponse extends SystemCheckPolicyResponse {
  examTitle: string
  examType: ExamType
  attempt: { id: string; status: AttemptStatus } | null
}


export interface IntegrityEventInput {
  clientEventId: string
  type: IntegrityEventType
  occurredAt: string
  durationMs?: number
  details?: Record<string, unknown>
}

export interface IntegrityEventRequest {
  events: IntegrityEventInput[]
}

export interface IntegrityWarning {
  eventId: string
  type: IntegrityEventType
  message: string
}

export interface IntegrityEventResponse {
  attemptId: string
  attemptStatus: AttemptStatus
  violationCount: number
  warningsRemaining: number | null
  warnings: IntegrityWarning[]
}

export interface RelatedIntegrityAttempt {
  attemptId: string
  studentName: string
  hasDecision: boolean
}
