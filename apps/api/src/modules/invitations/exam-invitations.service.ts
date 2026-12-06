// Owner: Member 1
import { Injectable } from '@nestjs/common'
import type { ExamInvitation, ExamInvitationList, InviteStudentsResult } from '@evalune/contracts'
import type { ExamInvitation as InvitationRow, Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { ExamsService, type ExamAccessInfo, type ExamSummary } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import { OrganizationsService } from '../organizations/organizations.service'
import { ContactsService } from '../users/contacts/contacts.service'
import { UsersService } from '../users/users.service'
import { InvitationDeliveryService } from './invitation-delivery.service'
import {
  attemptStartedCannotRevoke,
  examClosed,
  examNotFound,
  examNotPublished,
  examNotSendable,
  invitationNotFound,
  invitationNotPending,
  invitationNotResendable,
  invitationNotRevocable,
} from './invitation-errors'
import { approvedNotice, deniedNotice, revokedNotice, type InvitationNotice } from './invitation-notices'
import {
  canChangeInvitations,
  JOINABLE_INVITATION_STATUSES,
  REINVITABLE_STATUSES,
  REVOCABLE_STATUSES,
} from './invitation-rules'
import { toExamInvitation, toInvitationExam } from './invitations.mapper'

const INVITED_AGAIN = {
  status: 'invited',
  source: 'email',
  userId: null,
  lastSentAt: null,
  // A reinvitation begins a new delivery cycle; a prior claim must not delay its first send.
  sendCount: 0,
  openedAt: null,
  joinedAt: null,
  approvedAt: null,
  deniedAt: null,
  revokedAt: null,
} satisfies Prisma.ExamInvitationUncheckedUpdateManyInput

@Injectable()
export class ExamInvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly delivery: InvitationDeliveryService,
    private readonly contacts: ContactsService,
  ) {}

  async list(exam: ExamAccessInfo): Promise<ExamInvitationList> {
    const summary = await this.requireSummary(exam.id)
    const rows = await this.prisma.examInvitation.findMany({
      where: { examId: exam.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    })
    return { exam: toInvitationExam(summary, exam.organizationId), items: await this.present(rows) }
  }

  async invite(exam: ExamAccessInfo, emails: string[]): Promise<InviteStudentsResult> {
    await this.requireChangeable(exam)

    const addresses = [...emails].sort()
    const saved = await this.prisma.$transaction(async (tx) => {
      const reopened = await this.inviteAgain(tx, exam.id, addresses)
      const created = await this.inviteNew(tx, exam.id, addresses)
      return [...reopened, ...created]
    })

    await this.delivery.sendPending(exam.id)

    const invitedEmails = new Set(saved.map(({ email }) => email))
    const invited = await this.prisma.examInvitation.findMany({
      where: { id: { in: saved.map(({ id }) => id) } },
      orderBy: { email: 'asc' },
    })
    return {
      invited: await this.present(invited),
      alreadyInvited: addresses.filter((email) => !invitedEmails.has(email)),
    }
  }

  async inviteContacts(exam: ExamAccessInfo, teacherId: string, userIds: string[]): Promise<InviteStudentsResult> {
    const emails = await this.contacts.invitableEmails(teacherId, userIds, 'student')
    return this.invite(exam, emails)
  }

  async approve(exam: ExamAccessInfo, invitationId: string): Promise<ExamInvitation> {
    await this.requireChangeable(exam)
    const now = new Date()
    const notice = approvedNotice(await this.requireSummary(exam.id))
    return this.answerRequest(exam.id, invitationId, { status: 'joined', approvedAt: now, joinedAt: now }, notice)
  }

  async deny(exam: ExamAccessInfo, invitationId: string): Promise<ExamInvitation> {
    await this.requireChangeable(exam)
    const notice = deniedNotice(await this.requireSummary(exam.id))
    return this.answerRequest(exam.id, invitationId, { status: 'denied', deniedAt: new Date() }, notice)
  }

  async resend(exam: ExamAccessInfo, invitationId: string): Promise<ExamInvitation> {
    await this.requireChangeable(exam)
    if (exam.status === 'draft') throw examNotPublished()

    const delivery = await this.delivery.prepareResend(exam.id)
    if (!delivery) throw examNotSendable()

    const { sent, sendNotification } = await this.prisma.$transaction(async (tx) => {
      const [sent] = await tx.examInvitation.updateManyAndReturn({
        where: { id: invitationId, examId: exam.id, status: { in: [...JOINABLE_INVITATION_STATUSES] } },
        data: { lastSentAt: new Date(), sendCount: { increment: 1 } },
      })
      if (!sent) return { sent: null, sendNotification: () => {} }
      return { sent, sendNotification: await this.delivery.notifyAgain(tx, delivery, sent) }
    })
    if (!sent) {
      await this.requireInvitation(this.prisma, exam.id, invitationId)
      throw invitationNotResendable()
    }

    sendNotification()
    this.delivery.sendAgain(delivery, sent)
    return this.presentOne(sent)
  }

  async revoke(exam: ExamAccessInfo, invitationId: string): Promise<ExamInvitation> {
    await this.requireChangeable(exam)
    const notice = revokedNotice(await this.requireSummary(exam.id))
    const current = await this.requireInvitation(this.prisma, exam.id, invitationId)
    const studentId = await this.accountIdOf(current.email)

    const { row, sendNotification } = await this.prisma.$transaction(async (tx) => {
      const currentExam = await this.exams.lockForSession(tx, exam.id)
      if (!currentExam || currentExam.archivedAt !== null || currentExam.ownerId !== exam.ownerId) throw examNotFound()
      await this.organizations.assertPublicationAccess(tx, currentExam.organizationId, currentExam.ownerId)
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      if (!canChangeInvitations(currentExam, now)) throw examClosed()
      const [revoked] = await tx.examInvitation.updateManyAndReturn({
        where: { id: invitationId, examId: exam.id, status: { in: [...REVOCABLE_STATUSES] }, startedAt: null },
        data: { status: 'revoked', revokedAt: now },
      })
      if (!revoked) return { row: await this.requireAlreadyRevoked(tx, exam.id, invitationId), sendNotification: () => {} }

      const userIds = studentId && knowsAboutExam(revoked) ? [studentId] : []
      const sendNotification = await this.notifications.notify(tx, { ...notice, userIds })
      return { row: revoked, sendNotification }
    })

    sendNotification()
    return this.presentOne(row)
  }

  // Changes

  private inviteAgain(tx: Prisma.TransactionClient, examId: string, emails: string[]): Promise<InvitationRow[]> {
    return tx.examInvitation.updateManyAndReturn({
      where: { examId, email: { in: emails }, status: { in: [...REINVITABLE_STATUSES] }, startedAt: null },
      data: INVITED_AGAIN,
    })
  }

  private inviteNew(tx: Prisma.TransactionClient, examId: string, emails: string[]): Promise<InvitationRow[]> {
    return tx.examInvitation.createManyAndReturn({
      data: emails.map((email) => ({ examId, email, source: 'email' as const, status: 'invited' as const })),
      skipDuplicates: true,
    })
  }

  private async answerRequest(
    examId: string,
    invitationId: string,
    answer: Prisma.ExamInvitationUncheckedUpdateManyInput,
    notice: InvitationNotice,
  ): Promise<ExamInvitation> {
    const request = await this.requireInvitation(this.prisma, examId, invitationId)
    const studentId = await this.accountIdOf(request.email)

    const { row, sendNotification } = await this.prisma.$transaction(async (tx) => {
      const [answered] = await tx.examInvitation.updateManyAndReturn({
        where: { id: invitationId, examId, status: 'pending_approval' },
        data: answer,
      })
      if (!answered) throw invitationNotPending()

      const sendNotification = await this.notifications.notify(tx, { ...notice, userIds: studentId ? [studentId] : [] })
      return { row: answered, sendNotification }
    })

    sendNotification()
    return this.presentOne(row)
  }

  // Checks

  private async requireChangeable(exam: ExamAccessInfo): Promise<void> {
    await this.organizations.requireWritable(exam.organizationId)
    if (!canChangeInvitations(exam, new Date())) throw examClosed()
  }

  private async requireSummary(examId: string): Promise<ExamSummary> {
    const summary = await this.exams.getSummary(examId)
    if (!summary) throw examNotFound()
    return summary
  }

  private async requireInvitation(db: Prisma.TransactionClient, examId: string, id: string): Promise<InvitationRow> {
    const row = await db.examInvitation.findFirst({ where: { id, examId } })
    if (!row) throw invitationNotFound()
    return row
  }

  private async requireAlreadyRevoked(tx: Prisma.TransactionClient, examId: string, id: string): Promise<InvitationRow> {
    const row = await this.requireInvitation(tx, examId, id)
    if (row.status === 'revoked') return row
    if (row.startedAt) throw attemptStartedCannotRevoke()
    throw invitationNotRevocable()
  }

  // Reads

  private async accountIdOf(email: string): Promise<string | null> {
    const account = await this.users.findByEmail(email)
    return account?.id ?? null
  }

  private async present(rows: InvitationRow[]): Promise<ExamInvitation[]> {
    const userIds = rows.map(({ userId }) => userId).filter((id) => id !== null)
    const users = await this.users.getSummaries(userIds)
    const userById = new Map(users.map((user) => [user.id, user]))
    return rows.map((row) => toExamInvitation(row, row.userId ? userById.get(row.userId) : undefined))
  }

  private async presentOne(row: InvitationRow): Promise<ExamInvitation> {
    const [invitation] = await this.present([row])
    return invitation
  }
}

function knowsAboutExam(invitation: InvitationRow): boolean {
  return invitation.lastSentAt !== null || invitation.userId !== null
}
