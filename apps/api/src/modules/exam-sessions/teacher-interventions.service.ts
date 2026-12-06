import { createHash } from 'node:crypto'
import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import type { TeacherAttemptCommand, TeacherInterventionReceipt } from '@evalune/contracts'
import { TEACHER_INTERVENTION } from '../../common/events'
import { AppError } from '../../common/errors/app-error'
import { examEntryAvailability } from '../../common/exam-entry-window'
import type { AttemptStatus, Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamsService, type SessionExamInfo } from '../exams/exams.service'
import { InvitationsService } from '../invitations/invitations.service'
import { LocationGateReadService } from '../location/location-gate-read.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { AttemptConnectionsGateway, type ExamConnectionProof } from './attempt-connections.gateway'
import { AttemptTransitionsService, type AttemptSubmission } from './attempt-transitions.service'

export const TEACHER_MESSAGE = 'exam.teacher-message'
const AUDIT_ACTION = 'exam.teacher_intervention'
const running: AttemptStatus[] = ['in_progress', 'disconnected', 'locked']
const preparing: AttemptStatus[] = ['invited', 'ready']

const attemptSelect = {
  id: true, studentId: true, status: true, startedAt: true, endsAt: true, submittedAt: true,
  extraSeconds: true, admittedAt: true,
} satisfies Prisma.AttemptSelect

function notFound() {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam or Attempt not found.')
}

function conflict(message = 'This action is unavailable in the current Attempt state.') {
  return new AppError(HttpStatus.CONFLICT, 'CONFLICT', message)
}

function lobby(exam: SessionExamInfo, now: Date) {
  const state = examEntryAvailability(exam, now)
  return state === 'lobby' || state === 'start'
}

type Target = { examId: string; attempt?: { id: string; studentId: string } }
type CommittedAction = {
  receipt: TeacherInterventionReceipt
  afterCommit?: () => void
}
type ActionScope = { tx: Prisma.TransactionClient; exam: SessionExamInfo; teacherId: string; now: Date }

@Injectable()
export class TeacherInterventionsService {
  private readonly logger = new Logger(TeacherInterventionsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly invitations: InvitationsService,
    private readonly transitions: AttemptTransitionsService,
    private readonly connections: AttemptConnectionsGateway,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly locationGate: LocationGateReadService,
    private readonly events: EventEmitter2,
  ) {}

  async apply(attemptId: string, teacherId: string, key: string, command: TeacherAttemptCommand) {
    const locator = await this.prisma.attempt.findUnique({ where: { id: attemptId }, select: { examId: true, studentId: true } })
    if (!locator) throw notFound()

    return this.execute({ examId: locator.examId, attempt: { id: attemptId, studentId: locator.studentId } }, teacherId, key, command, async scope => {
      const { tx, exam } = scope
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM attempts WHERE id = ${attemptId}::uuid FOR UPDATE
      `
      if (!locked) throw notFound()
      const attempt = await tx.attempt.findUniqueOrThrow({ where: { id: attemptId }, select: attemptSelect })
      let [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      const isRunning = exam.status === 'open' && running.includes(attempt.status)
        && attempt.startedAt !== null && attempt.endsAt !== null && attempt.submittedAt === null
      const inTime = isRunning && attempt.endsAt! > now
      const inLobby = preparing.includes(attempt.status) && !attempt.startedAt && !attempt.submittedAt && lobby(exam, now)
      let submission: AttemptSubmission | undefined
      let body: string
      switch (command.action) {
        case 'message':
          if (!inTime && !inLobby) throw conflict()
          const recipient = await tx.user.findFirst({
            where: { id: attempt.studentId, role: 'student', status: 'active', deletedAt: null }, select: { id: true },
          })
          if (!recipient) throw notFound()
          body = command.message
          break
        case 'add-time': {
          if (!inTime || attempt.extraSeconds > 2_147_483_647 - command.seconds) throw conflict()
          const endsAt = new Date(attempt.endsAt!.getTime() + command.seconds * 1000)
          await tx.attempt.update({ where: { id: attemptId }, data: { endsAt, extraSeconds: { increment: command.seconds } } })
          body = `Your teacher added ${command.seconds} seconds to your exam.`
          break
        }
        case 'lock':
          if (!inTime || !['in_progress', 'disconnected'].includes(attempt.status)) throw conflict()
          await this.transitions.lock(tx, attemptId, command.reason, teacherId)
          body = `Your teacher locked your attempt. ${command.reason}`
          break
        case 'unlock':
          if (!inTime || attempt.status !== 'locked') throw conflict()
          await this.transitions.unlock(tx, attemptId, teacherId,
            this.connections.hasLiveOwner(attemptId, attempt.studentId) ? 'in_progress' : 'disconnected')
          body = `Your teacher unlocked your attempt. ${command.reason}`
          break
        case 'force-submit': {
          if (!isRunning) throw conflict()
          const reason = inTime ? 'teacher' : 'time_up'
          submission = await this.transitions.submit(tx, attemptId, reason, inTime ? teacherId : null, now)
          body = inTime ? 'Your teacher submitted your saved answers.' : 'Time expired and your saved answers were submitted.'
          break
        }
        case 'admit': {
          if (!inLobby || examEntryAvailability(exam, now) !== 'start' || exam.type !== 'on_site' || attempt.admittedAt) throw conflict()
          const rule = await tx.locationRule.findUnique({ where: { examId: exam.id },
            select: { mapEnabled: true, networkEnabled: true, roomCodeEnabled: true } })
          if (!rule || !Object.values(rule).some(Boolean)) throw conflict('This Exam has no Location gate to waive.')
          if (await this.locationGate.hasPassed(tx, exam.id, attemptId)) throw conflict('This student already passed Location.')
          const [admissionClock] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
          now = admissionClock.now
          const deadline = exam.windowStartsAt!.getTime() + (exam.durationMinutes ?? 0) * 60_000 + attempt.extraSeconds * 1000
          if (examEntryAvailability(exam, now) !== 'start' || now.getTime() >= deadline) throw conflict()
          await tx.attempt.update({ where: { id: attemptId }, data: { admittedAt: now } })
          await tx.locationCheck.create({
            data: { examId: exam.id, attemptId, method: 'manual', kind: 'initial', passed: true, checkedAt: now },
          })
          body = `Your teacher approved manual entry. ${command.reason}`
          break
        }
      }

      const send = await this.notify(scope, [attempt.studentId], command.action, body, attemptId)
      return {
        receipt: { affected: 1, serverTime: now.toISOString() },
        afterCommit: () => {
          if (submission) this.dispatch(() => submission.afterCommit((name, event) => this.events.emit(name, event)))
          this.dispatch(send)
          this.dispatch(() => { this.events.emit(TEACHER_INTERVENTION, { examId: exam.id, attemptIds: submission ? [] : [attemptId] }) })
        },
      }
    })
  }

  async broadcast(examId: string, teacherId: string, key: string, message: string) {
    return this.execute({ examId }, teacherId, key, { action: 'message', message }, async scope => {
      const { tx, exam, now } = scope
      const conditions: Prisma.AttemptWhereInput[] = []
      if (lobby(exam, now)) conditions.push({ status: { in: preparing }, startedAt: null })
      if (exam.status === 'open') conditions.push({ status: { in: running }, startedAt: { not: null }, endsAt: { gt: now } })
      if (!conditions.length) throw conflict('The Exam is unavailable for messaging.')
      const recipients = await tx.attempt.findMany({
        where: { examId, submittedAt: null, OR: conditions,
          student: { deletedAt: null, role: 'student', status: 'active', examInvitations: { some: { examId, status: 'joined' } } } },
        select: { id: true, studentId: true },
      })
      const notPrepared = lobby(exam, now) ? await tx.examInvitation.findMany({
        where: { examId, status: 'joined', userId: { not: null },
          user: { deletedAt: null, role: 'student', status: 'active', attempts: { none: { examId } } } },
        select: { userId: true },
      }) : []
      const candidates = [...new Set([
        ...recipients.map(row => row.studentId), ...notPrepared.flatMap(row => row.userId ? [row.userId] : []),
      ])]
      const authorized = await this.invitations.lockJoinedRecipients(tx, examId, candidates)
      const userIds = candidates.filter(id => authorized.has(id))
      if (!userIds.length) throw conflict('There are no eligible participants to message.')
      const send = await this.notify(scope, userIds, 'message', message)
      return {
        receipt: { affected: userIds.length, serverTime: now.toISOString() },
        afterCommit: () => {
          this.dispatch(send)
          this.dispatch(() => { this.events.emit(TEACHER_INTERVENTION, { examId, attemptIds: recipients.filter(row => authorized.has(row.studentId)).map(row => row.id) }) })
        },
      }
    })
  }

  async studentMessages(attemptId: string, studentId: string, proof: ExamConnectionProof) {
    return this.prisma.$transaction(async tx => {
      const attempt = await tx.attempt.findFirst({
        where: { id: attemptId, studentId }, select: { examId: true },
      })
      if (!attempt) throw notFound()
      const exam = await this.exams.lockForSession(tx, attempt.examId)
      if (!exam || exam.archivedAt) throw notFound()
      await this.organizations.assertActiveForAttempt(tx, exam.organizationId)
      await this.invitations.assertEligibleAndLock(tx, exam.id, studentId)
      this.connections.assertOwnership(attemptId, studentId, proof)
      const messages = await tx.notification.findMany({
        where: { userId: studentId, type: TEACHER_MESSAGE, readAt: null,
          payload: { path: ['examId'], equals: attempt.examId } },
        select: { id: true, body: true, createdAt: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 20,
      })
      return { messages: messages.map(({ createdAt, ...message }) => ({ ...message, createdAt: createdAt.toISOString() })) }
    })
  }

  private async execute(target: Target, teacherId: string, key: string, command: TeacherAttemptCommand,
    apply: (scope: ActionScope) => Promise<CommittedAction>) {
    const effect = await this.prisma.$transaction(async tx => {
      const exam = await this.exams.lockForSession(tx, target.examId)
      if (!exam || exam.ownerId !== teacherId || exam.archivedAt) throw notFound()
      await this.organizations.assertPublicationAccess(tx, exam.organizationId, teacherId)

      if (target.attempt) await this.invitations.assertEligibleAndLock(tx, exam.id, target.attempt.studentId)
      const targetType = target.attempt ? 'attempt' : 'exam'
      const targetId = target.attempt?.id ?? exam.id
      const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex')
      const previous = await tx.auditEvent.findFirst({
        where: { actorId: teacherId, action: AUDIT_ACTION, targetType, targetId,
          details: { path: ['requestKey'], equals: key } },
        select: { details: true },
      })
      if (previous) {
        const details = previous.details
        if (!details || typeof details !== 'object' || Array.isArray(details) || details.fingerprint !== fingerprint) {
          throw conflict('This Idempotency-Key belongs to a different action.')
        }
        const receipt = details.receipt
        if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)
          || typeof receipt.affected !== 'number' || typeof receipt.serverTime !== 'string') {
          throw new Error('Stored teacher intervention receipt is invalid')
        }
        return { receipt: { affected: receipt.affected, serverTime: receipt.serverTime } }
      }

      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      const result = await apply({ tx, exam, teacherId, now })
      await this.audit.record(tx, {
        actorId: teacherId, action: AUDIT_ACTION, targetType, targetId, organizationId: exam.organizationId,
        details: { requestKey: key, fingerprint, ...(command.action === 'message' ? { action: command.action } : command),
          receipt: { ...result.receipt } },
      })
      return result
    }, { isolationLevel: 'ReadCommitted' })
    effect.afterCommit?.()
    return effect.receipt
  }

  private notify({ tx, exam }: ActionScope, userIds: string[], action: TeacherAttemptCommand['action'], body: string, attemptId?: string) {
    const message = action === 'message'
    return this.notifications.notify(tx, {
      userIds, category: 'update', type: message ? TEACHER_MESSAGE : `exam.teacher-${action}`,
      title: message ? 'Message from your teacher' : 'Exam updated by your teacher', body,
      ...(message ? { realtimeBody: 'Open notifications to read your teacher’s message.' } : {}),
      payload: { examId: exam.id, ...(attemptId ? { attemptId } : {}) },
      ...(message ? { targetUrl: '/notifications' } : action === 'admit'
        ? { targetUrl: `/student/exams/${exam.id}/waiting` } : {}),
    })
  }

  private dispatch(run: () => void) {
    try { run() } catch { this.logger.warn('Could not dispatch a committed teacher intervention') }
  }
}
