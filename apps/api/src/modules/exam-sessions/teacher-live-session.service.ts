import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { LiveAttemptEvents, LiveMonitorPage, LiveSessionResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { EXAM_CLOSED, type ExamClosed } from '../../common/events'
import { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamsService } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { AttemptTransitionsService } from './attempt-transitions.service'

const examSelect = {
  id: true, title: true, status: true, windowStartsAt: true, windowEndsAt: true,
} satisfies Prisma.ExamSelect

function monitorAttempts(examId: string): Prisma.AttemptWhereInput {
  return {
    examId,
    OR: [
      { startedAt: { not: null } },
      { student: { examInvitations: { some: { examId, status: 'joined' } } } },
    ],
  }
}

const alertFilter = {
  OR: [{ countsAsViolation: true }, { type: { in: ['SECOND_SESSION', 'OUT_OF_AREA'] } }],
} satisfies Prisma.IntegrityEventWhereInput

function ownedExam(examId: string, teacherId: string): Prisma.ExamWhereInput {
  return {
    id: examId, ownerId: teacherId, archivedAt: null,
    organization: { deletedAt: null, memberships: { some: { userId: teacherId } } },
  }
}

function notFound() {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
}

function notOpen() {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'The exam is not open.')
}

function summary(exam: Prisma.ExamGetPayload<{ select: typeof examSelect }>, now: Date): LiveSessionResponse {
  const canInitialize = exam.status === 'open' || exam.status === 'published'
  return {
    examId: exam.id, title: exam.title, status: exam.status,
    windowStartsAt: exam.windowStartsAt?.toISOString() ?? null,
    windowEndsAt: exam.windowEndsAt?.toISOString() ?? null,
    serverTime: now.toISOString(),
    canMonitor: exam.status !== 'draft',
    canInitialize,
  }
}

async function clock(tx: Prisma.TransactionClient) {
  const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
  return now
}

export const LIVE_SESSION_ENDED = 'exam.live-session-ended'

@Injectable()
export class TeacherLiveSessionService {
  private readonly logger = new Logger(TeacherLiveSessionService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly transitions: AttemptTransitionsService,
    private readonly events: EventEmitter2,
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
  ) {}

  async canSubscribe(examId: string, teacherId: string) {
    return !!await this.prisma.exam.findFirst({
      where: { ...ownedExam(examId, teacherId), status: { not: 'draft' } }, select: { id: true },
    })
  }

  async read(examId: string, teacherId: string, initialize = false) {
    const exam = await this.prisma.exam.findFirst({ where: ownedExam(examId, teacherId), select: examSelect })
    if (!exam) throw notFound()
    const value = summary(exam, await clock(this.prisma))
    if (initialize && !value.canInitialize) throw notOpen()
    return value
  }

  async attempts(examId: string, teacherId: string, page: number, status?: LiveMonitorPage['attempts'][number]['status'], search?: string, alerts?: boolean) {
    return this.prisma.$transaction(async (tx): Promise<LiveMonitorPage> => {
      const exam = await tx.exam.findFirst({ where: ownedExam(examId, teacherId), select: examSelect })
      if (!exam || exam.status === 'draft') throw notFound()
      const where: Prisma.AttemptWhereInput = {
        ...monitorAttempts(exam.id), status,
        student: search ? { name: { contains: search, mode: 'insensitive' } } : undefined,
        integrityEvents: alerts ? { some: alertFilter } : undefined,
      }
      const records = await tx.attempt.findMany({
        where, skip: (page - 1) * 50, take: 50, orderBy: { id: 'asc' },
        select: {
          id: true, status: true, endsAt: true, admittedAt: true, student: { select: { name: true, avatarFileId: true } },
          _count: { select: {
            answers: { where: { OR: [{ selectedOptionIds: { isEmpty: false } }, { text: { notIn: [''] } }] } },
            attemptQuestions: true,
            integrityEvents: { where: { countsAsViolation: true } },
          } },
          integrityEvents: {
            where: alertFilter, take: 1, orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
            select: { type: true, severity: true, occurredAt: true },
          },
        },
      })
      const total = await tx.attempt.count({ where })
      const grouped = await tx.attempt.groupBy({ by: ['status'], where: monitorAttempts(exam.id), _count: true })
      const alerted = await tx.attempt.count({ where: { ...monitorAttempts(exam.id), integrityEvents: { some: alertFilter } } })
      return {
        session: summary(exam, await clock(tx)),
        total,
        counts: Object.fromEntries(grouped.map(row => [row.status, row._count])),
        alerted,
        attempts: records.map(row => {
          const alert = row.integrityEvents[0]
          return {
            attemptId: row.id, studentName: row.student.name, studentAvatarUrl: this.users.avatarUrl(row.student.avatarFileId),
            status: row.status,
            answeredCount: row._count.answers, questionCount: row._count.attemptQuestions,
            endsAt: row.endsAt?.toISOString() ?? null, violationCount: row._count.integrityEvents,
            ...(row.admittedAt ? { admitted: true } : {}),
            latestAlert: alert ? { ...alert, occurredAt: alert.occurredAt.toISOString() } : null,
          }
        }),
      }
    }, { isolationLevel: 'RepeatableRead' })
  }

  /** The student drawer's timeline: one monitored attempt of my exam, its latest 100 events oldest first. */
  async attemptEvents(examId: string, teacherId: string, attemptId: string): Promise<LiveAttemptEvents> {
    const attempt = await this.prisma.attempt.findFirst({
      where: {
        id: attemptId, ...monitorAttempts(examId),
        exam: { ...ownedExam(examId, teacherId), status: { not: 'draft' } },
      },
      select: {
        id: true,
        integrityEvents: {
          take: 100, orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
          select: { id: true, type: true, severity: true, occurredAt: true, durationMs: true, countsAsViolation: true },
        },
      },
    })
    if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    const events = attempt.integrityEvents.reverse().map(event => ({ ...event, occurredAt: event.occurredAt.toISOString() }))
    return { attemptId: attempt.id, events }
  }

  async end(examId: string, teacherId: string) {
    const result = await this.prisma.$transaction(async tx => {
      const exam = await this.exams.lockForSession(tx, examId)
      if (!exam || exam.ownerId !== teacherId || exam.archivedAt) throw notFound()
      await this.organizations.assertPublicationAccess(tx, exam.organizationId, teacherId)
      const now = await clock(tx)
      if (exam.status === 'closed') return { session: summary(exam, now) }
      if (exam.status !== 'open') throw notOpen()

      const attempts = await tx.attempt.findMany({
        where: { examId: exam.id, startedAt: { not: null }, submittedAt: null,
          status: { in: ['in_progress', 'disconnected', 'locked'] } },
        orderBy: { id: 'asc' }, select: { id: true, studentId: true, endsAt: true },
      })
      // Hold every invitation before touching any Attempt. The outer Exam
      // lock serializes Start, Answer writes, Recovery and timeout finalization.
      for (const attempt of attempts) await this.invitations.lockForAttempt(tx, exam.id, attempt.studentId)
      const transitions = []
      for (const attempt of attempts) {
        const reason = attempt.endsAt && attempt.endsAt <= now ? 'time_up' : 'session_ended'
        transitions.push(await this.transitions.submit(tx, attempt.id, reason, reason === 'time_up' ? null : teacherId, now))
      }
      const closed = await this.exams.closeSession(tx, exam.id, now, teacherId)
      const send = await this.notifications.notify(tx, {
        userIds: attempts.map(attempt => attempt.studentId), category: 'update', type: LIVE_SESSION_ENDED,
        title: 'Exam ended', body: 'Your saved answers were submitted when the exam ended.',
        payload: { examId: exam.id },
      })
      return { session: summary(closed, now), transitions, send }
    }, { timeout: 60_000 })
    if (result.transitions) {
      for (const transition of result.transitions) {
        try { transition.afterCommit((name, event) => this.events.emit(name, event)) }
        catch { this.logger.error(`Could not dispatch committed submission for Exam ${examId}`) }
      }
      try { result.send?.() }
      catch { this.logger.error(`Could not dispatch closure notifications for Exam ${examId}`) }
      try { this.events.emit(LIVE_SESSION_ENDED, { examId: result.session.examId }) }
      catch { this.logger.error(`Could not dispatch committed closure for Exam ${examId}`) }
      try { this.events.emit(EXAM_CLOSED, { examId } satisfies ExamClosed) }
      catch { this.logger.error(`Could not dispatch grading closure for Exam ${examId}`) }
    }
    return result.session
  }
}
