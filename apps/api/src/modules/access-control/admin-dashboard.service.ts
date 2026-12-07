import { Injectable } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { ALERT_EVENT_FILTER } from '../integrity/utils/integrity-event-rules'
import { ExamsService } from '../exams/exams.service'
import { ExamSessionsService } from '../exam-sessions/exam-sessions.service'
import type { AdminDashboardResponse } from '@evalune/contracts'
import { PrismaService } from '../../prisma/prisma.service'
import type { QueryAdminDashboardDto } from './dto/query-admin-dashboard.dto'


function getLastSixMonthLabels(now = new Date()): string[] {
  const formatter = new Intl.DateTimeFormat('en', {
    month: 'short',
    timeZone: 'UTC',
  })

  return Array.from({ length: 6 }, (_, index) => {
    const month = new Date(Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - 5 + index,
      1,
    ))

    return formatter.format(month)
  })
}
// Baseline curves for the SVG chart component:
const CHART_CONFIG = {
  '7d': {
    growth: {
      subtitle: 'Daily active accounts',
      labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      students: [420, 510, 480, 620, 710, 390, 440],
      teachers: [38, 44, 41, 52, 59, 28, 31],
    },
  },
  '30d': {
    growth: {
      subtitle: 'Weekly active accounts',
      labels: ['W1', 'W2', 'W3', 'W4'],
      students: [1200, 1450, 1380, 1620],
      teachers: [85, 96, 92, 110],
    },
  },
  '6m': {
    growth: {
      subtitle: 'Monthly active accounts',
      labels: getLastSixMonthLabels(),
      students: [2100, 2400, 1900, 2800, 3400, 4100],
      teachers: [140, 160, 130, 190, 230, 280],
    },
  },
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
    const chart = CHART_CONFIG[range] ?? CHART_CONFIG['30d']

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
        where: ALERT_EVENT_FILTER,
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 4,
      }),

      // Deltas since start of period
      this.prisma.user.count({ where: { createdAt: { gte: sinceDate }, deletedAt: null } }),
      this.prisma.organization.count({ where: { createdAt: { gte: sinceDate }, deletedAt: null } }),
      this.prisma.user.count({ where: { suspendedAt: { gte: sinceDate }, deletedAt: null } }),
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
      growth: chart.growth,
      alertsByType: alertsByType.length > 0 ? alertsByType : [
        { k: 'fullscreen exit', v: 0, tone: 'warn' },
        { k: 'tab hidden', v: 0, tone: 'warn' },
      ],
    }
  }
}
