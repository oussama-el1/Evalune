// Owner: Member 3
// US-40: teacher statistics (decision G13). Exam owner only (authorization-matrix); read-only.
import { HttpStatus, Injectable } from '@nestjs/common'
import {
  ANALYTICS_PASS_RATIO,
  type AnalyticsAttemptScope,
  type AnalyticsExamSummary,
  type AnalyticsIndexFilters,
  type AnalyticsKpis,
  type AnalyticsOutcomes,
  type AnalyticsPlatformStatistics,
  type AnalyticsQuestionStat,
  type AnalyticsTrendPoint,
  type PlatformStatisticsFilters,
  type ExamAnalyticsFilters,
  type ExamAnalyticsResponse,
} from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { GradingDataService, invalid, notFound } from '../grading/grading-data'
import { InvitationsService } from '../invitations/invitations.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { loadExamScores, selectAttempts, type ExamScores, type ScoredAttempt } from './analytics-data'
import { chooseBucket, isoDay, platformSeries, type SeriesWindow } from './platform-series'
import { discrimination, distribution, maybe, mean, median, passed, round1, round2 } from './analytics-math'

/** Statistics exist once answers stop coming in (L2). Draft, Published, Open and Cancelled exams have none. */
export const ANALYZABLE_STATUSES = ['closed', 'in_review', 'results_published'] as const
type AnalyzableStatus = (typeof ANALYZABLE_STATUSES)[number]
/** At most this many exams on the trend line. */
export const TREND_MAX_POINTS = 12

const examSelect = {
  id: true,
  ownerId: true,
  organizationId: true,
  title: true,
  group: true,
  status: true,
  type: true,
  code: true,
  windowStartsAt: true,
  windowEndsAt: true,
} satisfies Prisma.ExamSelect

type ExamRow = Prisma.ExamGetPayload<{ select: typeof examSelect }>

/** One student line of an export (CSV row, PDF table row). Names and emails are personal data (G13). */
export interface ExportStudentRow {
  attempt: ScoredAttempt
  name: string
  email: string
  passed: boolean
}

/** Everything an export renders: the same statistics as the page, plus one row per counted attempt. */
export interface ExportData {
  analytics: ExamAnalyticsResponse
  students: ExportStudentRow[]
  generatedAt: Date
}

export interface AnalyticsReportContext {
  organizationName: string
  teacherName: string
}

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly data: GradingDataService,
    private readonly sessions: ExamSessionsService,
    private readonly invitations: InvitationsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
  ) {}

  private loadScores(examIds: readonly string[]) {
    return loadExamScores({ prisma: this.prisma, data: this.data, sessions: this.sessions }, examIds)
  }

  /**
   * GET /analytics/exams: the teacher's closed, in review and published exams, newest first. Like the grading
   * index: only schools the teacher still belongs to, and no archived exam.
   */
  async listExams(teacherId: string, filters: AnalyticsIndexFilters, organizationId?: string): Promise<AnalyticsExamSummary[]> {
    const organizationIds = await this.organizations.scopeForUser(teacherId, organizationId)
    if (organizationIds.length === 0) return []
    // TODO(Member 2, C7): ExamsService.listOwnedSummaries has no `group` (filter and column), so the exam rows
    // are still read here. Student counts come from InvitationsService.
    const exams = await this.prisma.exam.findMany({
      where: {
        ownerId: teacherId,
        organizationId: { in: organizationIds },
        archivedAt: null,
        status: { in: [...ANALYZABLE_STATUSES] },
        ...examFilterWhere(filters),
      },
      orderBy: [{ windowStartsAt: 'desc' }, { id: 'asc' }],
      select: examSelect,
    })
    const examIds = exams.map((exam) => exam.id)
    const [scores, eligible] = await Promise.all([this.loadScores(examIds), this.invitations.countEligible(examIds)])
    return exams.map((exam) => {
      const examScores = scores.get(exam.id)!
      const counted = selectAttempts(examScores.attempts, 'all')
      return {
        ...header(exam),
        studentCount: eligible.get(exam.id) ?? 0,
        submittedCount: examScores.attempts.length,
        averagePercent: maybe(mean(counted.map((attempt) => attempt.percent))),
        passRate: passRateOf(counted),
        provisional: examScores.provisional,
      }
    })
  }

  /** GET /exams/{examId}/analytics. The guard already checked ownership. */
  async examAnalytics(examId: string, filters: ExamAnalyticsFilters): Promise<ExamAnalyticsResponse> {
    return (await this.compute(examId, filters)).analytics
  }

  private async compute(examId: string, filters: ExamAnalyticsFilters): Promise<{ analytics: ExamAnalyticsResponse; counted: ScoredAttempt[] }> {
    const exam = await this.loadExam(examId)
    const scope: AnalyticsAttemptScope = filters.attempts ?? 'all'
    const trendExams = await this.trendExams(exam, filters)
    const [scores, eligible] = await Promise.all([
      this.loadScores(trendExams.map((row) => row.id)),
      this.invitations.countEligible([examId]),
    ])
    const studentCount = eligible.get(examId) ?? 0
    const own = scores.get(examId)!
    const counted = selectAttempts(own.attempts, scope)
    const trend = buildTrend(trendExams, scores, examId, scope)
    const currentIndex = trend.findIndex((point) => point.current)
    const previous = currentIndex > 0 ? trendExams[currentIndex - 1] : undefined
    const previousPassRate = previous ? passRateOf(selectAttempts(scores.get(previous.id)!.attempts, scope)) : null
    const passRate = passRateOf(counted)

    const kpis: AnalyticsKpis = {
      includedCount: counted.length,
      submittedCount: own.attempts.length,
      studentCount,
      averageScore: maybe(mean(counted.map((attempt) => attempt.finalScore)), round2),
      averageMaxScore: maybe(mean(counted.map((attempt) => attempt.maxScore)), round2),
      averagePercent: maybe(mean(counted.map((attempt) => attempt.percent))),
      medianPercent: maybe(median(counted.map((attempt) => attempt.percent))),
      lowestPercent: counted.length ? round1(Math.min(...counted.map((attempt) => attempt.percent))) : null,
      highestPercent: counted.length ? round1(Math.max(...counted.map((attempt) => attempt.percent))) : null,
      passRate,
      passRateDelta: passRate !== null && previousPassRate !== null ? round1(passRate - previousPassRate) : null,
      averageTimeMinutes: maybe(mean(counted.flatMap((attempt) => attempt.timeSpentMinutes === null ? [] : [attempt.timeSpentMinutes]))),
      alertCount: counted.reduce((sum, attempt) => sum + attempt.alerts, 0),
      attemptsWithAlerts: counted.filter((attempt) => attempt.alerts > 0).length,
    }

    const analytics: ExamAnalyticsResponse = {
      exam: header(exam),
      filters: { ...cleanFilters(filters), attempts: scope },
      provisional: own.provisional,
      passRatio: ANALYTICS_PASS_RATIO,
      kpis,
      outcomes: outcomesOf(own.attempts.length, counted),
      distribution: distribution(counted.map((attempt) => attempt.percent)),
      questions: questionStats(own, counted),
      trend,
    }
    return { analytics, counted }
  }

  /** The organization and teacher names printed at the top of the PDF export. */
  async reportContext(examId: string): Promise<AnalyticsReportContext> {
    const exam = await this.loadExam(examId)
    const [organizationNames, [owner]] = await Promise.all([
      this.organizations.getNames([exam.organizationId]),
      this.users.getSummaries([exam.ownerId]),
    ])
    return {
      organizationName: organizationNames.get(exam.organizationId) ?? 'Evalune',
      teacherName: owner?.name ?? 'Teacher',
    }
  }

  /** The data an export job renders, with the filters stored on the job (G13). */
  async exportData(examId: string, filters: ExamAnalyticsFilters): Promise<ExportData> {
    const { analytics, counted } = await this.compute(examId, filters)
    const people = new Map((await this.users.getSummaries(counted.map((attempt) => attempt.studentId))).map((user) => [user.id, user]))
    const students = counted
      .map((attempt) => ({
        attempt,
        name: people.get(attempt.studentId)?.name ?? 'Unknown student',
        email: people.get(attempt.studentId)?.email ?? '',
        passed: !attempt.cancelled && passed(attempt.finalScore, attempt.maxScore),
      }))
      .sort((a, b) => a.name.localeCompare(b.name) || a.attempt.attemptId.localeCompare(b.attempt.attemptId))
    return { analytics, students, generatedAt: new Date() }
  }

  /**
   * `GET /admin/statistics` (AdminPlatformStatistics) and its live updates. Platform-wide counts only: no names,
   * no exam titles. The range defaults to the last 6 months; exam counts filter on the exam's creation date.
   */
  async platformStatistics(filters: PlatformStatisticsFilters = {}): Promise<AnalyticsPlatformStatistics> {
    const range = platformRange(filters)
    const window: SeriesWindow = { since: range.from, until: range.toExclusive, bucket: chooseBucket(range.from, range.toExclusive) }
    // TODO(Member 2, C7): platform-wide exam and attempt counts have no Exams / ExamSessions method yet.
    const examWhere: Prisma.ExamWhereInput = { createdAt: { gte: range.from, lt: range.toExclusive } }
    const [byStatus, submittedAttemptCount, results, series, alertGroups] = await Promise.all([
      this.prisma.exam.groupBy({ by: ['status'], where: examWhere, _count: { _all: true } }),
      this.prisma.attempt.count({ where: { submittedAt: { not: null }, exam: examWhere } }),
      this.prisma.attemptResult.findMany({ where: { exam: examWhere }, select: { finalScore: true, maxScore: true, cancelled: true } }),
      platformSeries(this.prisma, window),
      // TODO(Member 4, C7): no IntegrityService method counts events per type for a period yet.
      this.prisma.integrityEvent.groupBy({
        by: ['type'],
        where: { receivedAt: { gte: range.from, lt: range.toExclusive } },
        _count: { _all: true },
      }),
    ])
    const percents = results
      .filter((row) => !row.cancelled && row.maxScore.toNumber() > 0)
      .map((row) => (row.finalScore.toNumber() / row.maxScore.toNumber()) * 100)
    return {
      from: isoDay(range.from),
      to: isoDay(new Date(range.toExclusive.getTime() - 1)),
      bucket: window.bucket,
      examCountByStatus: Object.fromEntries(byStatus.map((row) => [row.status, row._count._all])),
      submittedAttemptCount,
      publishedResultCount: results.length,
      averagePublishedPercent: maybe(mean(percents)),
      series,
      alertsByType: alertGroups
        .map((row) => ({ type: row.type, count: row._count._all }))
        .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
    }
  }

  /** The exam header; 409 when the exam cannot have statistics yet. */
  async loadExam(examId: string): Promise<ExamRow & { status: AnalyzableStatus }> {
    // TODO(Member 2, C7): read through an ExamsService method when one returns owner and group (getSummary has neither).
    const exam = await this.prisma.exam.findUnique({ where: { id: examId }, select: examSelect })
    if (!exam) throw notFound('Exam not found.')
    if (!isAnalyzable(exam.status)) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Statistics are available once the exam is closed.')
    }
    return exam as ExamRow & { status: AnalyzableStatus }
  }

  /**
   * The trend: the owner's analyzable exams in the same group (or all without a group, if this exam has none),
   * inside the date filter, oldest first. Always contains this exam; at most TREND_MAX_POINTS, ending at it.
   */
  private async trendExams(exam: ExamRow, filters: AnalyticsIndexFilters): Promise<ExamRow[]> {
    const rows = await this.prisma.exam.findMany({
      where: {
        ownerId: exam.ownerId,
        status: { in: [...ANALYZABLE_STATUSES] },
        group: exam.group === null ? null : { equals: exam.group, mode: 'insensitive' },
        ...examFilterWhere({ from: filters.from, to: filters.to }),
      },
      orderBy: [{ windowStartsAt: 'asc' }, { id: 'asc' }],
      select: examSelect,
    })
    if (!rows.some((row) => row.id === exam.id)) {
      rows.push(exam)
      rows.sort((a, b) => (a.windowStartsAt?.getTime() ?? 0) - (b.windowStartsAt?.getTime() ?? 0))
    }
    const end = rows.findIndex((row) => row.id === exam.id) + 1
    return rows.slice(Math.max(0, end - TREND_MAX_POINTS), end)
  }
}

function isAnalyzable(status: string): status is AnalyzableStatus {
  return (ANALYZABLE_STATUSES as readonly string[]).includes(status)
}

function header(exam: ExamRow): ExamAnalyticsResponse['exam'] {
  return {
    id: exam.id,
    title: exam.title,
    group: exam.group,
    status: exam.status as AnalyzableStatus,
    type: exam.type,
    code: exam.code,
    windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
  }
}

function passRateOf(attempts: readonly ScoredAttempt[]): number | null {
  if (attempts.length === 0) return null
  return round1((attempts.filter((attempt) => !attempt.cancelled && passed(attempt.finalScore, attempt.maxScore)).length / attempts.length) * 100)
}

/** The donut: counted attempts split by the 50% pass mark, the rest of the submitted ones are "excluded". */
function outcomesOf(submittedCount: number, counted: readonly ScoredAttempt[]): AnalyticsOutcomes {
  const passedCount = counted.filter((attempt) => !attempt.cancelled && passed(attempt.finalScore, attempt.maxScore)).length
  return { passed: passedCount, failed: counted.length - passedCount, excluded: Math.max(0, submittedCount - counted.length) }
}

function questionStats(scores: ExamScores, counted: readonly ScoredAttempt[]): AnalyticsQuestionStat[] {
  return scores.questions.map((row) => {
    const given = counted.filter((attempt) => attempt.questionIds.includes(row.questionId))
    const points = row.question.points
    const values = given.map((attempt) => attempt.scores.get(row.questionId) ?? 0)
    const isCorrect = (attempt: ScoredAttempt) => points > 0 && (attempt.scores.get(row.questionId) ?? 0) >= points - 1e-9
    return {
      questionId: row.questionId,
      number: row.number,
      text: row.question.text,
      type: row.question.type,
      points,
      givenCount: given.length,
      answeredCount: given.filter((attempt) => attempt.answered.has(row.questionId)).length,
      averageScore: maybe(mean(values), round2),
      correctRate: given.length ? round1((given.filter(isCorrect).length / given.length) * 100) : null,
      discrimination: discrimination(given.map((attempt) => ({ examPercent: attempt.percent, correct: isCorrect(attempt) }))),
    }
  })
}

function buildTrend(exams: readonly ExamRow[], scores: Map<string, ExamScores>, currentId: string, scope: AnalyticsAttemptScope): AnalyticsTrendPoint[] {
  const averages: number[] = []
  return exams.map((exam) => {
    const average = mean(selectAttempts(scores.get(exam.id)!.attempts, scope).map((attempt) => attempt.percent))
    if (average !== null) averages.push(average)
    return {
      examId: exam.id,
      title: exam.title,
      date: exam.windowStartsAt?.toISOString() ?? null,
      averagePercent: maybe(average),
      runningAveragePercent: maybe(mean(averages)),
      current: exam.id === currentId,
    }
  })
}

/** `YYYY-MM-DD` dates, inclusive, in UTC (validated by the DTO). */
/** Default and widest platform range. */
const PLATFORM_DEFAULT_MONTHS = 6
const PLATFORM_MAX_DAYS = 5 * 366

/** The inclusive `YYYY-MM-DD` range as UTC instants; `to` defaults to today and `from` to 6 months before it. */
export function platformRange(filters: PlatformStatisticsFilters, now = new Date()): { from: Date; toExclusive: Date } {
  const to = filters.to ? new Date(`${filters.to}T00:00:00.000Z`) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const toExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000)
  const from = filters.from
    ? new Date(`${filters.from}T00:00:00.000Z`)
    : new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth() - PLATFORM_DEFAULT_MONTHS, to.getUTCDate() + 1))
  if (from >= toExclusive) throw invalid('from', 'The start date must be on or before the end date.')
  if (toExclusive.getTime() - from.getTime() > PLATFORM_MAX_DAYS * 24 * 60 * 60 * 1000) {
    throw invalid('from', 'Choose a range of at most 5 years.')
  }
  return { from, toExclusive }
}

function dateRange(filters: Pick<AnalyticsIndexFilters, 'from' | 'to'>): Prisma.DateTimeFilter | null {
  if (!filters.from && !filters.to) return null
  return {
    ...(filters.from && { gte: new Date(`${filters.from}T00:00:00.000Z`) }),
    ...(filters.to && { lte: new Date(`${filters.to}T23:59:59.999Z`) }),
  }
}

function examFilterWhere(filters: AnalyticsIndexFilters): Prisma.ExamWhereInput {
  const range = dateRange(filters)
  return {
    ...(filters.group && { group: { equals: filters.group.trim(), mode: 'insensitive' } }),
    ...(range && { windowStartsAt: range }),
  }
}

/** The filters as echoed back and stored on an export: no empty values. */
export function cleanFilters(filters: ExamAnalyticsFilters): ExamAnalyticsFilters {
  return {
    ...(filters.group?.trim() && { group: filters.group.trim() }),
    ...(filters.from && { from: filters.from }),
    ...(filters.to && { to: filters.to }),
    ...(filters.attempts && { attempts: filters.attempts }),
  }
}
