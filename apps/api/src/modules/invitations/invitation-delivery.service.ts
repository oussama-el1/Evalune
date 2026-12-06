// Owner: Member 1
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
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

const RETRY_AFTER_MS = 15 * 60_000
const RECOVERY_INTERVAL_MS = 60_000
const RECOVERY_BATCH_SIZE = 100
const NEVER_SENT = { source: 'email', status: 'invited', lastSentAt: null } satisfies Prisma.ExamInvitationWhereInput

/** Never claimed, or claimed so long ago that the send was interrupted. */
function dueForSending(): Prisma.ExamInvitationWhereInput {
  const leaseStart = new Date(Date.now() - RETRY_AFTER_MS)
  return { OR: [{ sendCount: 0 }, { updatedAt: { lt: leaseStart } }] }
}

interface Recipient {
  id: string
  email: string
}

interface ClaimedRecipient extends Recipient {
  updatedAt: Date
  sendCount: number
}

export interface Delivery {
  exam: LinkedExam
  organizationName: string
  teacherName: string
}

@Injectable()
export class InvitationDeliveryService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InvitationDeliveryService.name)
  private recoveryTimer?: ReturnType<typeof setInterval>
  private recovering = false

  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly links: AppLinksService,
  ) {}

  onModuleInit(): void {
    this.recoveryTimer = setInterval(() => {
      runInBackground(this.logger, 'pending invitation recovery', () => this.recoverPending())
    }, RECOVERY_INTERVAL_MS)
    this.recoveryTimer.unref()
    runInBackground(this.logger, 'pending invitation startup recovery', () => this.recoverPending())
  }

  onModuleDestroy(): void {
    if (this.recoveryTimer) clearInterval(this.recoveryTimer)
  }

  async sendPending(examId: string): Promise<void> {
    const exam = await this.findSendableExam(examId)
    if (!exam) return

    const waiting = await this.findNeverSent(exam.id)
    if (waiting.length === 0) return

    const delivery = await this.prepareDelivery(exam)
    const accountIds = await this.accountIdsByEmail(waiting)

    const { claimed, sendNotifications } = await this.prisma.$transaction(async (tx) => {
      const claimed = await this.claim(tx, waiting)
      // A retry may need another email, but the first claim already persisted its notification.
      const sendNotifications = await this.notifyAccounts(tx, delivery,
        claimed.filter((recipient) => recipient.sendCount === 1), accountIds)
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

  /** A resend also reaches the account, which may have been created after the first email. */
  async notifyAgain(tx: Prisma.TransactionClient, delivery: Delivery, recipient: Recipient): Promise<SendAfterCommit> {
    const accountIds = await this.accountIdsByEmail([recipient])
    return this.notifyAccounts(tx, delivery, [recipient], accountIds)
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
      where: { examId, ...NEVER_SENT, ...dueForSending() },
      select: { id: true, email: true },
    })
  }

  /** Recover a publish that committed before its after-commit handoff, or an interrupted SMTP send. */
  private async recoverPending(): Promise<void> {
    if (this.recovering) return
    this.recovering = true
    try {
      await this.recoverAllBatches()
    } finally {
      this.recovering = false
    }
  }

  private async recoverAllBatches(): Promise<void> {
    let afterExamId: string | undefined
    for (;;) {
      const examIds = await this.findRecoverableExamIds(afterExamId)
      for (const examId of examIds) await this.recoverExam(examId)
      if (examIds.length < RECOVERY_BATCH_SIZE) return
      afterExamId = examIds[examIds.length - 1]
    }
  }

  private async findRecoverableExamIds(afterExamId: string | undefined): Promise<string[]> {
    const rows = await this.prisma.examInvitation.findMany({
      where: {
        ...NEVER_SENT,
        ...dueForSending(),
        ...(afterExamId && { examId: { gt: afterExamId } }),
        exam: { status: { in: ['published', 'open'] }, archivedAt: null, windowEndsAt: { gt: new Date() } },
      },
      distinct: ['examId'],
      orderBy: { examId: 'asc' },
      take: RECOVERY_BATCH_SIZE,
      select: { examId: true },
    })
    return rows.map((row) => row.examId)
  }

  private async recoverExam(examId: string): Promise<void> {
    try {
      await this.sendPending(examId)
    } catch (error) {
      this.logger.error(`Invitation recovery failed for exam ${examId}.`, error)
    }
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

  private claim(tx: Prisma.TransactionClient, waiting: Recipient[]): Promise<ClaimedRecipient[]> {
    return tx.examInvitation.updateManyAndReturn({
      where: { id: { in: waiting.map(({ id }) => id) }, ...NEVER_SENT, ...dueForSending() },
      data: { sendCount: { increment: 1 } },
      select: { id: true, email: true, updatedAt: true, sendCount: true },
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
    runInBackground(this.logger, 'exam invitation emails', () => this.sendOneByOne(delivery, recipients))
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

  private async sendOneByOne(delivery: Delivery, recipients: Recipient[]): Promise<void> {
    for (const recipient of recipients) {
      try {
        await this.mail.send(this.emailFor(delivery, recipient))
        if (isClaimedRecipient(recipient)) {
          await this.prisma.examInvitation.updateMany({
            where: { id: recipient.id, updatedAt: recipient.updatedAt, lastSentAt: null },
            data: { lastSentAt: new Date() },
          })
        }
      } catch (error) {
        this.logger.error(`Invitation email for ${recipient.id} remains eligible for recovery.`, error)
      }
    }
  }
}

function isClaimedRecipient(recipient: Recipient): recipient is ClaimedRecipient {
  return 'updatedAt' in recipient && recipient.updatedAt instanceof Date
}
