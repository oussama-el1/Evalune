// Owner: Member 1
import { HttpStatus, Injectable } from '@nestjs/common'
import { isUUID } from 'class-validator'
import type { ExamInvitationStatus, JoinExamResult, PublicExamSummary } from '@evalune/contracts'
import type { ExamInvitation, ExamJoinLink, Prisma } from '../../generated/prisma/client'
import { AppError } from '../../common/errors/app-error'
import { isUniqueViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import type { AuthContext } from '../access-control/auth-context'
import { ExamsService } from '../exams/exams.service'
import { NotificationsService } from '../notifications/notifications.service'
import type { SendAfterCommit } from '../notifications/notifications.types'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import {
  attemptAlreadyStarted,
  emailNotVerified,
  examFull,
  examLinkNotFound,
  invitationRevoked,
  joinClosed,
  notInvited,
  requestDenied,
  studentAccountRequired,
} from './invitation-errors'
import {
  isFull,
  isJoinOpen,
  isLinkedExam,
  JOINABLE_INVITATION_STATUSES,
  linkStateOf,
  PLACE_HOLDING_STATUSES,
  type LinkedExam,
} from './invitation-rules'
import { notificationTitle } from './notification-title'

interface Organization {
  name: string
  active: boolean
}

interface Student {
  id: string
  name: string
  email: string
}

@Injectable()
export class ExamJoinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exams: ExamsService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  async getPublicSummary(code: string, viewerId: string | null, invitationId: unknown): Promise<PublicExamSummary> {
    const exam = await this.requireLinkedExam(code)
    const organization = await this.requireOrganization(exam)
    const link = await this.findJoinLink(this.prisma, exam.id)
    const placesTaken = await this.countPlacesTaken(this.prisma, exam.id)
    const viewer = viewerId ? await this.users.getCurrentUser(viewerId) : null
    const viewerEmail = viewerId ? viewer?.email ?? '' : null // '' : a session whose account is gone sees no address
    const invitedEmail = await this.markOpened(exam.id, invitationId, viewerEmail)
    const me = viewer ? await this.viewerStatus(exam.id, viewer) : null

    const linkState = linkStateOf({
      joinOpen: isJoinOpen(exam, organization.active, new Date()),
      linkEnabled: link?.enabled ?? false,
      capacity: link?.capacity ?? null,
      placesTaken,
    })

    return {
      code: exam.code,
      title: exam.title,
      organizationName: organization.name,
      type: exam.type,
      status: exam.status,
      windowStartsAt: exam.windowStartsAt.toISOString(),
      windowEndsAt: exam.windowEndsAt.toISOString(),
      durationMinutes: exam.durationMinutes,
      requiresApproval: link?.enabled === true && link.requiresApproval,
      linkState,
      me: me ? { status: me } : null,
      invitedEmail,
    }
  }

  async join(code: string, auth: AuthContext): Promise<JoinExamResult> {
    const exam = await this.requireLinkedExam(code)
    this.assertCanJoin(auth)

    const organization = await this.requireOrganization(exam)
    if (!isJoinOpen(exam, organization.active, new Date())) throw joinClosed()

    const student = await this.requireStudent(auth.userId)
    const invitation = await this.findInvitation(this.prisma, exam.id, student.email)
    if (invitation) return this.joinFromInvitation(invitation, auth)
    return this.joinFromLink(exam, student, auth)
  }

  // --- Joining ---------------------------------------------------------------------------------

  private assertCanJoin(auth: AuthContext): void {
    if (auth.role !== 'student') throw studentAccountRequired()
    if (!auth.emailVerified) throw emailNotVerified()
  }

  private async joinFromInvitation(invitation: ExamInvitation, auth: AuthContext): Promise<JoinExamResult> {
    if (await this.isLeftByDeletedAccount(invitation, auth.userId)) return this.takeOverInvitation(invitation, auth)

    const settled = resultForSettledStatus(invitation.status)
    if (settled) return settled

    const joined = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.examInvitation.updateMany({
        where: { id: invitation.id, status: { in: [...JOINABLE_INVITATION_STATUSES] } },
        data: { status: 'joined', joinedAt: new Date(), userId: auth.userId },
      })
      if (count === 0) return false

      if (!auth.onboarded) await this.users.onboardAsStudent(tx, auth.userId)
      return true
    })
    if (joined) return { status: 'joined' }

    return this.joinFromCurrentRow(invitation.id, auth)
  }

  private async takeOverInvitation(invitation: ExamInvitation, auth: AuthContext): Promise<JoinExamResult> {
    if (invitation.startedAt) throw attemptAlreadyStarted()

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.examInvitation.updateMany({
        where: { id: invitation.id, status: invitation.status, userId: invitation.userId, startedAt: null },
        data: { userId: auth.userId },
      })
      if (count === 0) return

      if (!auth.onboarded) await this.users.onboardAsStudent(tx, auth.userId)
    })

    return this.joinFromCurrentRow(invitation.id, auth)
  }

  private async joinFromLink(exam: LinkedExam, student: Student, auth: AuthContext): Promise<JoinExamResult> {
    try {
      const { result, sendNotification } = await this.prisma.$transaction((tx) => this.createLinkJoin(tx, exam, student, auth))
      sendNotification()
      return result
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      const invitation = await this.findInvitation(this.prisma, exam.id, student.email)
      if (!invitation) throw error
      return this.joinFromInvitation(invitation, auth)
    }
  }

  private async createLinkJoin(
    tx: Prisma.TransactionClient,
    exam: LinkedExam,
    student: Student,
    auth: AuthContext,
  ): Promise<{ result: JoinExamResult; sendNotification: SendAfterCommit }> {
    // Locks the link settings until this transaction ends
    await tx.$queryRaw`SELECT id FROM exam_join_links WHERE exam_id = ${exam.id}::uuid FOR UPDATE`
    const link = await this.findJoinLink(tx, exam.id)
    if (!link?.enabled) throw notInvited()
    if (isFull(link.capacity, await this.countPlacesTaken(tx, exam.id))) throw examFull()

    if (!auth.onboarded) await this.users.onboardAsStudent(tx, auth.userId)
    const status: ExamInvitationStatus = link.requiresApproval ? 'pending_approval' : 'joined'
    const invitation = await tx.examInvitation.create({
      data: {
        examId: exam.id,
        email: student.email,
        userId: student.id,
        source: 'link',
        status,
        ...(status === 'joined' && { joinedAt: new Date() }),
      },
    })

    const sendNotification = status === 'pending_approval'
      ? await this.notifyJoinRequested(tx, exam, student, invitation.id)
      : () => {}
    return { result: { status }, sendNotification }
  }

  private notifyJoinRequested(
    tx: Prisma.TransactionClient,
    exam: LinkedExam,
    student: Student,
    invitationId: string,
  ): Promise<SendAfterCommit> {
    return this.notifications.notify(tx, {
      userIds: [exam.ownerId],
      category: 'invite',
      type: 'exam.join_requested',
      title: notificationTitle(`${student.name} asks to join ${exam.title}`),
      body: 'Approve or deny the request on the exam\'s invitations page.',
      payload: { examId: exam.id, invitationId },
      targetUrl: `/teacher/exams/${exam.id}/invitations`,
    })
  }

  private async joinFromCurrentRow(invitationId: string, auth: AuthContext): Promise<JoinExamResult> {
    const current = await this.prisma.examInvitation.findUniqueOrThrow({ where: { id: invitationId } })
    return this.joinFromInvitation(current, auth)
  }

  private async isLeftByDeletedAccount(invitation: ExamInvitation, userId: string): Promise<boolean> {
    if (!PLACE_HOLDING_STATUSES.includes(invitation.status)) return false
    if (invitation.userId === userId) return false
    if (invitation.userId === null) return true

    const holder = await this.users.getAccessProfile(invitation.userId)
    return holder?.deleted ?? true
  }

  // "Opened" and the viewer

  /**
   * Marks a pending invitation opened and returns its address for the sign-up form. Nothing once the invitation is no
   * longer pending (revoked, joined...), and nothing for a signed-in viewer with another address.
   */
  private async markOpened(examId: string, invitationId: unknown, viewerEmail: string | null): Promise<string | null> {
    if (typeof invitationId !== 'string' || !isUUID(invitationId)) return null
    const invitation = await this.prisma.examInvitation.findFirst({
      where: { id: invitationId, examId, status: { in: [...JOINABLE_INVITATION_STATUSES] } },
      select: { email: true },
    })
    if (!invitation) return null
    if (viewerEmail !== null && !sameEmail(viewerEmail, invitation.email)) return null

    await this.prisma.examInvitation.updateMany({
      where: { id: invitationId, status: 'invited' },
      data: { status: 'opened', openedAt: new Date() },
    })
    return invitation.email
  }

  private async viewerStatus(examId: string, viewer: { id: string; email: string }): Promise<ExamInvitationStatus | null> {
    const invitation = await this.findInvitation(this.prisma, examId, viewer.email)
    if (!invitation) return null
    if (await this.isLeftByDeletedAccount(invitation, viewer.id)) return 'invited'
    return invitation.status
  }

  // Reads

  private async requireLinkedExam(code: string): Promise<LinkedExam> {
    if (code.includes('\0')) throw examLinkNotFound()

    const exam = await this.exams.getByCode(code)
    if (!exam || !isLinkedExam(exam)) throw examLinkNotFound()
    return exam
  }

  private async requireOrganization(exam: LinkedExam): Promise<Organization> {
    try {
      const organization = await this.organizations.requireExisting(exam.organizationId)
      return { name: organization.name, active: organization.status === 'active' }
    } catch (error) {
      if (isNotFound(error)) throw examLinkNotFound()
      throw error
    }
  }

  private async requireStudent(userId: string): Promise<Student> {
    const user = await this.users.requireUser(userId)
    return { id: user.id, name: user.name, email: user.email }
  }

  private findInvitation(db: Prisma.TransactionClient, examId: string, email: string): Promise<ExamInvitation | null> {
    return db.examInvitation.findUnique({ where: { examId_email: { examId, email } } })
  }

  private findJoinLink(db: Prisma.TransactionClient, examId: string): Promise<ExamJoinLink | null> {
    return db.examJoinLink.findUnique({ where: { examId } })
  }

  private countPlacesTaken(db: Prisma.TransactionClient, examId: string): Promise<number> {
    return db.examInvitation.count({
      where: { examId, source: 'link', status: { in: [...PLACE_HOLDING_STATUSES] } },
    })
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof AppError && error.getStatus() === HttpStatus.NOT_FOUND
}

function resultForSettledStatus(status: ExamInvitationStatus): JoinExamResult | null {
  switch (status) {
    case 'joined':
      return { status: 'joined' }
    case 'pending_approval':
      return { status: 'pending_approval' }
    case 'revoked':
      throw invitationRevoked()
    case 'denied':
      throw requestDenied()
    default:
      return null
  }
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}
