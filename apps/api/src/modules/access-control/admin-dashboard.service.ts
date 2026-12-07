import { Injectable } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { ExamsService } from '../exams/exams.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import { UsersService } from '../users/users.service'
import type { AdminDashboardRange, AdminDashboardResponse } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import type { QueryAdminDashboardDto } from './dto/query-admin-dashboard.dto'
// Member 3's helpers (plain functions, no module import): the same buckets as GET /admin/statistics.
import { accountGrowth, bucketStart, type SeriesWindow } from '../analytics/platform-series'
import { ALERT_EVENT_FILTER } from '../integrity/utils/integrity-event-rules'

/** The growth chart of each range: one point per day (7 and 30 days) or per month (6 months), ending today. */
const GROWTH_WINDOWS: Record<AdminDashboardRange, { bucket: 'day' | 'month'; points: number; subtitle: string }> = {
  '7d': { bucket: 'day', points: 7, subtitle: 'Total accounts per day' },
  '30d': { bucket: 'day', points: 30, subtitle: 'Total accounts per day' },
  '6m': { bucket: 'month', points: 6, subtitle: 'Total accounts per month' },
}

function growthWindow(range: AdminDashboardRange, now = new Date()): SeriesWindow {
  const { bucket, points } = GROWTH_WINDOWS[range]
  const today = bucketStart(now, 'day')
  const since = bucket === 'day'
    ? new Date(today.getTime() - (points - 1) * 24 * 60 * 60 * 1000)
    : new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (points - 1), 1))
  return { since, until: new Date(today.getTime() + 24 * 60 * 60 * 1000), bucket }
}

function growthLabel(period: string, bucket: 'day' | 'month'): string {
  const date = new Date(`${period}T00:00:00.000Z`)
  return bucket === 'day'
    ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : date.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })
}

@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async getStats(query: QueryAdminDashboardDto): Promise<AdminDashboardResponse> {

    const range = query.range ?? '30d'
    const growthConfig = GROWTH_WINDOWS[range] ?? GROWTH_WINDOWS['30d']
    const window = growthWindow(range in GROWTH_WINDOWS ? range : '30d')

    // 1. Time boundaries for today and for the chosen range:
    const startOfToday = new Date()
    startOfToday.setUTCHours(0, 0, 0, 0)

    const days = range === '7d' ? 7 : range === '6m' ? 180 : 30
    
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000) // days to ms

    // 2. Run ALL real database counts in a single parallel batch:
    const [
      totalUsers,
      activeUsers,
      teachersCount,
      studentsCount,
      organizationsCount,
      suspendedAccounts,
      openExamsCount,
      { totalAttempts, attemptsToday, liveAttempts, submittedAttempts },
      alertsToday,
      escalatedCases,
      alertGroups, 
      // 👇 Real dynamic delta counts since the start of the period:
      newUsersSince,
      newOrgsSince,
      newSuspendedSince,
      growthPoints,
    ] = await Promise.all([
      // Platform totals
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { status: 'active', deletedAt: null } }),
      this.prisma.user.count({ where: { role: 'teacher', deletedAt: null } }),
      this.prisma.user.count({ where: { role: 'student', deletedAt: null } }),
      this.prisma.organization.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { status: 'suspended', deletedAt: null } }),
      this.exams.countAdminOpen(),
      this.moduleRef.get(ExamSessionsService, { strict: false }).adminAttemptStats(startOfToday),

      // Security alerts
      this.prisma.integrityEvent.count({ where: { ...ALERT_EVENT_FILTER, receivedAt: { gte: startOfToday } } }),
      this.prisma.integrityCase.count({ where: { escalatedToAdminAt: { not: null }, status: 'open' } }),
      this.prisma.integrityEvent.groupBy({
        by: ['type'],
        where: { ...ALERT_EVENT_FILTER, receivedAt: { gte: sinceDate } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 4,
      }),

      // Deltas since start of period
      this.prisma.user.count({ where: { createdAt: { gte: sinceDate }, deletedAt: null } }),
      this.prisma.organization.count({ where: { createdAt: { gte: sinceDate }, deletedAt: null } }),
      this.prisma.user.count({ where: { suspendedAt: { gte: sinceDate }, deletedAt: null } }),

      // Real growth curve: students and teachers on the platform at the end of each day or month
      this.growth(window),
    ])

    // 3. Compute real percentage and strings:
    const completionRate = totalAttempts > 0
      ? `${Math.round((submittedAttempts / totalAttempts) * 100)}%`
      : '100%'

    const alertsByType = alertGroups.map((g) => ({
      k: g.type.replace(/_/g, ' ').toLowerCase(),
      v: g._count.id,
      tone: 'warn',
    }))

    return {
      totalUsers: totalUsers.toLocaleString(),
      totalUsersDelta: `+${newUsersSince} this period`,
      activeUsers: activeUsers.toLocaleString(),
      activeUsersDelta: `+${Math.round((newUsersSince / Math.max(1, totalUsers)) * 100)}%`,
      teachersCount: teachersCount.toLocaleString(),
      studentsCount: studentsCount.toLocaleString(),
      organizationsCount: organizationsCount.toLocaleString(),
      organizationsDelta: `+${newOrgsSince}`,
      openExamsCount: openExamsCount.toLocaleString(),
      attemptsToday: attemptsToday.toLocaleString(),
      attemptsLiveLabel: `${liveAttempts} live now`,
      alertsToday: alertsToday.toLocaleString(),
      alertsEscalatedLabel: `${escalatedCases} escalated`,
      completionRate,
      autosaveLatency: null,
      suspendedAccounts: suspendedAccounts.toLocaleString(),
      suspendedDelta: `+${newSuspendedSince}`,
      uptimePct: null,
      growth: {
        subtitle: growthConfig.subtitle,
        labels: growthPoints.map((point) => growthLabel(point.period, window.bucket as 'day' | 'month')),
        students: growthPoints.map((point) => point.students),
        teachers: growthPoints.map((point) => point.teachers),
      },
      // Empty when there was no alert in the range: the chart shows its empty state instead of fake zeros.
      alertsByType,
    }
  }

  /**
   * Students and teachers on the platform at the end of each bucket: the accounts created before the window,
   * plus the new ones of each bucket (deleted accounts left out).
   */
  private async growth(window: SeriesWindow): Promise<{ period: string; students: number; teachers: number }[]> {
    const [points, studentsBefore, teachersBefore] = await Promise.all([
      accountGrowth(this.moduleRef.get(UsersService, { strict: false }), window),
      this.prisma.user.count({ where: { role: 'student', deletedAt: null, createdAt: { lt: window.since } } }),
      this.prisma.user.count({ where: { role: 'teacher', deletedAt: null, createdAt: { lt: window.since } } }),
    ])
    let students = studentsBefore
    let teachers = teachersBefore
    return points.map((point) => {
      students += point.newStudents
      teachers += point.newTeachers
      return { period: point.period, students, teachers }
    })
  }
}
