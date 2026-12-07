// Analytics and exports (Member 3). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).
import type { IntegrityEventType } from './integrity'

export const ExportFormat = {
  pdf: 'pdf',
  csv: 'csv',
  json: 'json',
  xml: 'xml',
} as const
export type ExportFormat = (typeof ExportFormat)[keyof typeof ExportFormat]

export const ExportStatus = {
  queued: 'queued',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
} as const
export type ExportStatus = (typeof ExportStatus)[keyof typeof ExportStatus]

// ---- US-40: statistics (decision G13) ----

/**
 * Which submitted attempts count: `all` (default) = every submitted attempt except cancelled ones;
 * `exclude_flagged` = also leave out attempts flagged by integrity; `include_cancelled` = also count
 * cancelled attempts (final score 0).
 */
export const AnalyticsAttemptScope = {
  all: 'all',
  exclude_flagged: 'exclude_flagged',
  include_cancelled: 'include_cancelled',
} as const
export type AnalyticsAttemptScope = (typeof AnalyticsAttemptScope)[keyof typeof AnalyticsAttemptScope]

/** Query of `GET /analytics/exams` (and the trend on the exam page). Dates are `YYYY-MM-DD`, inclusive. */
export interface AnalyticsIndexFilters {
  /** The exam's free-text group (E14), compared case-insensitively. */
  group?: string
  from?: string
  to?: string
}

/** Query of `GET /exams/{examId}/analytics`, also stored on an export job. */
export interface ExamAnalyticsFilters extends AnalyticsIndexFilters {
  attempts?: AnalyticsAttemptScope
}

/** A passed attempt scores at least this share of its maximum (G13: no pass mark exists in the data model). */
export const ANALYTICS_PASS_RATIO = 0.5

/** One row of the analytics index. Percentages are 0–100, rounded to 1 decimal; null when nobody counts. */
export interface AnalyticsExamSummary {
  id: string
  title: string
  group: string | null
  status: 'closed' | 'in_review' | 'results_published'
  type: 'remote' | 'on_site'
  code: string | null
  windowStartsAt: string | null
  windowEndsAt: string | null
  /** Students invited (joined, opened or invited). */
  studentCount: number
  submittedCount: number
  averagePercent: number | null
  passRate: number | null
  /** True until results are published: the numbers come from the live grades (G2, G13). */
  provisional: boolean
}

export interface AnalyticsKpis {
  /** Attempts counted after the `attempts` filter. */
  includedCount: number
  submittedCount: number
  studentCount: number
  /** Points, averaged over the counted attempts. With a question pool the maximum can differ per attempt. */
  averageScore: number | null
  averageMaxScore: number | null
  averagePercent: number | null
  medianPercent: number | null
  lowestPercent: number | null
  highestPercent: number | null
  passRate: number | null
  /** Pass rate minus the previous exam's in the trend (same group), in points; null without one. */
  passRateDelta: number | null
  /** From start to submit; null when no counted attempt has both times. */
  averageTimeMinutes: number | null
  alertCount: number
  attemptsWithAlerts: number
}

/** Ten bands of 10% (the last is 90–100%). */
export interface AnalyticsScoreBand {
  label: string
  fromPercent: number
  toPercent: number
  count: number
}

export interface AnalyticsQuestionStat {
  questionId: string
  number: number
  text: string
  type: 'qcm_single' | 'qcm_multiple' | 'short'
  points: number
  /** Counted attempts that were given this question (question pools, E6). */
  givenCount: number
  answeredCount: number
  averageScore: number | null
  /** % of counted attempts given the question that got full points. */
  correctRate: number | null
  /**
   * Correct rate of the top 27% minus the bottom 27% (by exam score), from -1 to 1; null with fewer than
   * 5 attempts. Low or negative values point at an unclear question.
   */
  discrimination: number | null
}

/** One exam of the trend line: this teacher's exams in the same group, oldest first. */
export interface AnalyticsTrendPoint {
  examId: string
  title: string
  date: string | null
  averagePercent: number | null
  /** Average of the teacher's exams in the trend up to and including this one (the "all your exams" line). */
  runningAveragePercent: number | null
  current: boolean
}

/**
 * Every submitted attempt in one of three slices (the donut chart): passed and failed are the counted attempts,
 * `excluded` the ones the `attempts` filter leaves out (cancelled, or flagged with `exclude_flagged`).
 * passed + failed + excluded = submittedCount.
 */
export interface AnalyticsOutcomes {
  passed: number
  failed: number
  excluded: number
}

export interface ExamAnalyticsResponse {
  exam: {
    id: string
    title: string
    group: string | null
    status: 'closed' | 'in_review' | 'results_published'
    type: 'remote' | 'on_site'
    code: string | null
    windowStartsAt: string | null
    windowEndsAt: string | null
  }
  filters: Required<Pick<ExamAnalyticsFilters, 'attempts'>> & AnalyticsIndexFilters
  provisional: boolean
  passRatio: number
  kpis: AnalyticsKpis
  outcomes: AnalyticsOutcomes
  distribution: AnalyticsScoreBand[]
  /** In exam order. */
  questions: AnalyticsQuestionStat[]
  trend: AnalyticsTrendPoint[]
}

// ---- Live updates (Advanced analytics dashboard module) ----

/** Why the numbers of an exam may have changed. */
export type AnalyticsChangeReason =
  | 'attempt_submitted'
  | 'scores_changed'
  | 'integrity_alert'
  | 'exam_closed'

/**
 * One `changed` event of the `GET /analytics/live` stream (Server-Sent Events). A teacher receives the changes of
 * their own exams; an admin receives every change (the platform numbers). The page refetches what it shows.
 */
export interface AnalyticsLiveEvent {
  examId: string
  reason: AnalyticsChangeReason
  /** ISO time the change was sent. */
  at: string
}

// ---- Platform statistics (GET /admin/statistics) ----

/** One point per day, week (Monday start) or month, chosen from the length of the date range. */
export type PlatformSeriesBucket = 'day' | 'week' | 'month'

export interface PlatformSeriesPoint {
  /** First day of the bucket, `YYYY-MM-DD` (UTC). */
  period: string
  newStudents: number
  newTeachers: number
  /** Every account (students, teachers, admins) at the end of the bucket. */
  totalAccounts: number
  newOrganizations: number
  totalOrganizations: number
  examsCreated: number
  attemptsStarted: number
  /** Attempts started in this bucket that were submitted. */
  attemptsSubmitted: number
  /** attemptsSubmitted / attemptsStarted in %, 1 decimal; null when none started. */
  completionRate: number | null
}

/** Query of `GET /admin/statistics`. `YYYY-MM-DD`, inclusive; default: the last 6 months. */
export interface PlatformStatisticsFilters {
  from?: string
  to?: string
}

/** `GET /admin/statistics` (AdminPlatformStatistics, US-40): platform-wide numbers only, no names. */
export interface AnalyticsPlatformStatistics {
  from: string
  to: string
  bucket: PlatformSeriesBucket
  /** Exams created in the range, by status now. */
  examCountByStatus: Partial<Record<'draft' | 'published' | 'open' | 'closed' | 'in_review' | 'results_published' | 'cancelled', number>>
  submittedAttemptCount: number
  publishedResultCount: number
  /** Over every published, not cancelled result. */
  averagePublishedPercent: number | null
  series: PlatformSeriesPoint[]
  /** Integrity events received in the range, most frequent first. */
  alertsByType: { type: IntegrityEventType; count: number }[]
}

// ---- US-40: exports (decisions G6, G13) ----

/** The formats built now. `json` and `xml` exist in the table for the bonus module but answer 422. */
export const AVAILABLE_EXPORT_FORMATS = ['pdf', 'csv'] as const satisfies readonly ExportFormat[]
export type AvailableExportFormat = (typeof AVAILABLE_EXPORT_FORMATS)[number]

export interface CreateExportRequest {
  format: AvailableExportFormat
  filters?: ExamAnalyticsFilters
}

export interface ExportJobResponse {
  id: string
  examId: string
  format: ExportFormat
  status: ExportStatus
  filters: ExamAnalyticsFilters
  /** Only while `ready` and not expired: a signed link valid 10 to 20 minutes (F5). Ask again for a new one. */
  downloadUrl: string | null
  fileName: string | null
  sizeBytes: number | null
  /** Why it failed, in words for the teacher. */
  errorMessage: string | null
  /** When the file is deleted (24 h after it is ready, G6). */
  expiresAt: string | null
  /** True once `expiresAt` has passed: the file is gone, export again. */
  expired: boolean
  createdAt: string
}
