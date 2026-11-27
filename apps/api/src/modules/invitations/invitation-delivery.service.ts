// Owner: Member 1
import { Injectable, Logger } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { runInBackground } from '../auth/background'
import { ExamsService } from '../exams/exams.service'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { MailService, type MailMessage } from '../notifications/mail/mail.service'
import { NotificationsService } from '../notifications/notifications.service'
import type { SendAfterCommit } from '../notifications/notifications.types'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import { examInvitationEmail } from './emails/exam-invitation-email'
import { examPath, isJoinOpen, isLinkedExam, type LinkedExam } from './invitation-rules'
import { notificationTitle } from './notification-title'

const NEVER_SENT = { source: 'email', status: 'invited', lastSentAt: null } satisfies Prisma.ExamInvitationWhereInput

interface Recipient {
  id: string
  email: string
}

export interface Delivery {
  exam: LinkedExam
  organizationName: string
  teacherName: string
}

@Injectable()
export class InvitationDeliveryService {
  private readonly logger = new Logger(InvitationDeliveryService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly links: AppLinksService,
  ) {}

  async sendPending(examId: string): Promise<void> {
    const exam = await this.findSendableExam(examId)
    if (!exam) return

    const waiting = await this.findNeverSent(exam.id)
    if (waiting.length === 0) return

    const delivery = await this.prepareDelivery(exam)
    const accountIds = await this.accountIdsByEmail(waiting)

    const { claimed, sendNotifications } = await this.prisma.$transaction(async (tx) => {
      const claimed = await this.claim(tx, waiting)
      const sendNotifications = await this.notifyAccounts(tx, delivery, claimed, accountIds)
      return { claimed, sendNotifications }
    })

    sendNotifications()
    this.emailInBackground(delivery, claimed)
  }

  async prepareResend(examId: string): Promise<Delivery | null> {
    const exam = await this.findSendableExam(examId)
    return exam ? this.prepareDelivery(exam) : null
  }

  sendAgain(delivery: Delivery, recipient: Recipient): void {
    this.emailInBackground(delivery, [recipient])
  }

  // Reads

  private async findSendableExam(examId: string): Promise<LinkedExam | null> {
    const access = await this.exams.getAccessInfo(examId)
    if (!access?.code) return null

    const exam = await this.exams.getByCode(access.code)
    if (!exam || !isLinkedExam(exam)) return null

    const organizationActive = await this.organizations.isActive(exam.organizationId)
    return isJoinOpen(exam, organizationActive, new Date()) ? exam : null
  }

  private findNeverSent(examId: string): Promise<Recipient[]> {
    return this.prisma.examInvitation.findMany({
      where: { examId, ...NEVER_SENT },
      select: { id: true, email: true },
    })
  }

  private async prepareDelivery(exam: LinkedExam): Promise<Delivery> {
    const organization = await this.organizations.requireExisting(exam.organizationId)
    const [teacher] = await this.users.getSummaries([exam.ownerId])
    return { exam, organizationName: organization.name, teacherName: teacher?.name ?? 'Your teacher' }
  }

  private async accountIdsByEmail(recipients: Recipient[]): Promise<Map<string, string>> {
    const accounts = await Promise.all(recipients.map(({ email }) => this.users.findByEmail(email)))
    const found = accounts.filter((account) => account !== null)
    return new Map(found.map((account) => [account.email, account.id]))
  }

  // Sending

  private claim(tx: Prisma.TransactionClient, waiting: Recipient[]): Promise<Recipient[]> {
    return tx.examInvitation.updateManyAndReturn({
      where: { id: { in: waiting.map(({ id }) => id) }, ...NEVER_SENT },
      data: { lastSentAt: new Date(), sendCount: { increment: 1 } },
      select: { id: true, email: true },
    })
  }

  private notifyAccounts(
    tx: Prisma.TransactionClient,
    { exam, teacherName }: Delivery,
    claimed: Recipient[],
    accountIds: Map<string, string>,
  ): Promise<SendAfterCommit> {
    const userIds = claimed.map(({ email }) => accountIds.get(email)).filter((id) => id !== undefined)

    return this.notifications.notify(tx, {
      userIds,
      category: 'invite',
      type: 'exam.invited',
      title: notificationTitle(`You're invited to ${exam.title}`),
      body: `${teacherName} invited you. Open the exam page to join.`,
      payload: { examId: exam.id },
      targetUrl: examPath(exam.code),
    })
  }

  private emailInBackground(delivery: Delivery, recipients: Recipient[]): void {
    const messages = recipients.map((recipient) => this.emailFor(delivery, recipient))
    runInBackground(this.logger, 'exam invitation emails', () => this.sendOneByOne(messages))
  }

  private emailFor({ exam, organizationName, teacherName }: Delivery, { id, email }: Recipient): MailMessage {
    return examInvitationEmail({
      to: email,
      examTitle: exam.title,
      organizationName,
      teacherName,
      windowStartsAt: exam.windowStartsAt,
      windowEndsAt: exam.windowEndsAt,
      durationMinutes: exam.durationMinutes,
      link: this.links.url(`${examPath(exam.code)}?i=${id}`),
    })
  }

  private async sendOneByOne(messages: MailMessage[]): Promise<void> {
    for (const message of messages) {
      await this.mail.send(message).catch(() => undefined)
    }
  }
}
