import { Injectable, Logger } from '@nestjs/common'
import type { InviteTeachersResult, OrganizationInvitation, UserOrganization, UserSummary } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'
import { isUniqueViolation } from '../../prisma/prisma-errors'
import { PrismaService } from '../../prisma/prisma.service'
import type { AuthContext } from '../access-control/auth-context'
import { runInBackground } from '../auth/background'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { MailService } from '../notifications/mail/mail.service'
import { NotificationsService } from '../notifications/notifications.service'
import { ContactsService } from '../users/contacts/contacts.service'
import { UsersService } from '../users/users.service'
import type { UserSummaryWithEmail } from '../users/users.types'
import { organizationInvitationEmail } from './emails/organization-invitation-email'
import { hashInvitationToken, newInvitationToken } from './invitation-token'
import {
  accountNotFound,
  alreadyMember,
  emailNotVerified,
  invitationExpired,
  invitationNotFound,
  teacherAccountRequired,
} from './organization-errors'
import { invitationSelect, toOrganizationInvitation, type InvitationRow } from './organization-invitations.mapper'
import { INVITATION_LIFETIME_MS } from './organization-rules'
import { OrganizationsService } from './organizations.service'

const ACCEPT_PAGE_PATH = '/organization-invite'

interface PendingInvite {
  email: string
  token: string
}

/** Teacher invitations to an organization service. */
@Injectable()
export class OrganizationInvitationsService {
  private readonly logger = new Logger(OrganizationInvitationsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly organizations: OrganizationsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
    private readonly links: AppLinksService,
    private readonly contacts: ContactsService,
  ) {}

  async invite(organizationId: string, inviterId: string, emails: string[]): Promise<InviteTeachersResult> {
    const organization = await this.organizations.requireWritable(organizationId)
    const addresses = [...new Set(emails)]

    const memberEmails = await this.memberEmails(organizationId)
    const alreadyMembers = addresses.filter((email) => memberEmails.has(email))
    const invites: PendingInvite[] = addresses
      .filter((email) => !memberEmails.has(email))
      .map((email) => ({ email, token: newInvitationToken() }))

    if (invites.length === 0) return { invitations: [], alreadyMembers }

    const inviter = await this.requireSummary(inviterId)
    const accountIds = await this.existingAccountIds(invites.map((invite) => invite.email))

    const { rows, sendNotifications } = await this.prisma.$transaction(async (tx) => {
      const saved: InvitationRow[] = []
      for (const invite of invites) {
        saved.push(await this.saveInvitation(tx, organizationId, inviterId, invite))
      }
      const send = await this.notifications.notify(tx, {
        userIds: accountIds,
        category: 'invite',
        type: 'organization.invited',
        title: `Invitation to join ${organization.name}`,
        body: `${inviter.name} invited you to join as a teacher. Open the link in the email we sent you to accept.`,
        payload: { organizationId },
      })
      return { rows: saved, sendNotifications: send }
    })

    sendNotifications()
    for (const invite of invites) {
      this.sendInvitationEmail(invite, organization.name, inviter.name)
    }

    const now = new Date()
    const invitedBy = toUserSummary(inviter)
    return {
      invitations: rows.map((row) => toOrganizationInvitation(row, invitedBy, now)),
      alreadyMembers,
    }
  }

  async inviteContacts(organizationId: string, inviterId: string, userIds: string[]): Promise<InviteTeachersResult> {
    const emails = await this.contacts.invitableEmails(inviterId, userIds, 'teacher')
    return this.invite(organizationId, inviterId, emails)
  }

  /** Stops a pending (or expired) invitation's link. */
  async revoke(organizationId: string, invitationId: string): Promise<void> {
    const organization = await this.organizations.requireWritable(organizationId)

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.organizationInvitation.updateManyAndReturn({
        where: { id: invitationId, organizationId, status: 'pending' },
        data: { status: 'revoked' },
        select: { email: true },
      })
      if (revoked.length === 0) {
        throw invitationNotFound()
      }

      const account = await this.users.findByEmail(revoked[0].email)
      return this.notifications.notify(tx, {
        userIds: account ? [account.id] : [],
        category: 'update',
        type: 'organization.invitation_revoked',
        title: `Invitation to ${organization.name} withdrawn`,
        body: 'The invitation link in your email no longer works.',
        payload: { organizationId },
      })
    })

    sendNotifications()
  }

  /**
   * `POST /organization-invitations/accept`: joins the organization as a Member.
   */
  async accept(token: string, auth: AuthContext): Promise<UserOrganization> {
    const invitation = await this.prisma.organizationInvitation.findUnique({
      where: { tokenHash: hashInvitationToken(token) },
      select: { id: true, organizationId: true, email: true, status: true, expiresAt: true },
    })
    const person = await this.requireSummary(auth.userId)

    const isForMe = invitation !== null && invitation.email === person.email
    if (!isForMe || invitation.status === 'revoked') throw invitationNotFound()
    if (await this.isMember(invitation.organizationId, auth.userId)) throw alreadyMember()
    if (invitation.status !== 'pending') throw invitationNotFound()
    if (invitation.expiresAt.getTime() <= Date.now()) throw invitationExpired()
    if (!auth.emailVerified) throw emailNotVerified()
    if (auth.onboarded && auth.role !== 'teacher') throw teacherAccountRequired()

    const organization = await this.organizations.requireWritable(invitation.organizationId)

    const sendNotifications = await this.prisma.$transaction(async (tx) => {
      await this.markAccepted(tx, invitation.id)
      if (!auth.onboarded) await this.users.onboardAsTeacher(tx, auth.userId)
      await this.createMembership(tx, organization.id, auth.userId)

      return this.notifications.notify(tx, {
        userIds: await this.ownerIds(tx, organization.id),
        category: 'update',
        type: 'organization.member_added',
        title: `${person.name} joined ${organization.name}`,
        body: 'They accepted your invitation and joined as a Member.',
        payload: { organizationId: organization.id },
        targetUrl: '/teacher/organization/members',
      })
    })

    sendNotifications()
    return { id: organization.id, name: organization.name, role: 'member' }
  }

  /** Invitations still waiting. */
  async listOpen(organizationId: string): Promise<OrganizationInvitation[]> {
    const rows = await this.prisma.organizationInvitation.findMany({
      where: { organizationId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
      select: invitationSelect,
    })
    const inviterIds = [...new Set(rows.map((row) => row.invitedById).filter((id) => id !== null))]
    const inviters = await this.users.getSummaries(inviterIds)
    const inviterById = new Map(inviters.map((inviter) => [inviter.id, toUserSummary(inviter)]))

    const now = new Date()
    return rows.map((row) => {
      const invitedBy = row.invitedById ? (inviterById.get(row.invitedById) ?? null) : null
      return toOrganizationInvitation(row, invitedBy, now)
    })
  }

  /** Creates the invitation row, or renews. */
  private saveInvitation(
    tx: Prisma.TransactionClient,
    organizationId: string,
    inviterId: string,
    invite: PendingInvite,
  ): Promise<InvitationRow> {
    const fresh = {
      tokenHash: hashInvitationToken(invite.token),
      status: 'pending' as const,
      invitedById: inviterId,
      expiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS),
      acceptedAt: null,
    }
    return tx.organizationInvitation.upsert({
      where: { organizationId_email: { organizationId, email: invite.email } },
      create: { organizationId, email: invite.email, ...fresh },
      update: fresh,
      select: invitationSelect,
    })
  }

  /**
    Mark invitation as accepted
   */
  private async markAccepted(tx: Prisma.TransactionClient, invitationId: string): Promise<void> {
    const now = new Date()
    const { count } = await tx.organizationInvitation.updateMany({
      where: { id: invitationId, status: 'pending', expiresAt: { gt: now } },
      data: { status: 'accepted', acceptedAt: now },
    })
    if (count === 0) throw alreadyMember()
  }

  /** Create a membership */
  private async createMembership(tx: Prisma.TransactionClient, organizationId: string, userId: string): Promise<void> {
    try {
      await tx.membership.create({ data: { organizationId, userId, role: 'member' } })
    } catch (error) {
      if (isUniqueViolation(error)) throw alreadyMember()
      throw error
    }
  }

  private async isMember(organizationId: string, userId: string): Promise<boolean> {
    const count = await this.prisma.membership.count({ where: { organizationId, userId } })
    return count > 0
  }

  private async ownerIds(tx: Prisma.TransactionClient, organizationId: string): Promise<string[]> {
    const owners = await tx.membership.findMany({
      where: { organizationId, role: 'owner' },
      select: { userId: true },
    })
    return owners.map((owner) => owner.userId)
  }

  /** Emails of the organization's current members. */
  private async memberEmails(organizationId: string): Promise<Set<string>> {
    const memberships = await this.prisma.membership.findMany({
      where: { organizationId },
      select: { userId: true },
    })
    const members = await this.users.getSummaries(memberships.map((membership) => membership.userId))
    return new Set(members.map((member) => member.email))
  }

  /** Ids of the accounts that already use some of these addresses */
  private async existingAccountIds(emails: string[]): Promise<string[]> {
    const accounts = await Promise.all(emails.map((email) => this.users.findByEmail(email)))
    return accounts.filter((account) => account !== null).map((account) => account.id)
  }

  /** get The User Summary for a sender */
  private async requireSummary(userId: string): Promise<UserSummaryWithEmail> {
    const [summary] = await this.users.getSummaries([userId])
    if (!summary) throw accountNotFound()
    return summary
  }

  /** send email Invitations */
  private sendInvitationEmail(invite: PendingInvite, organizationName: string, inviterName: string): void {
    const link = this.links.withToken(ACCEPT_PAGE_PATH, invite.token)
    const message = organizationInvitationEmail({ to: invite.email, organizationName, inviterName, link })
    runInBackground(this.logger, 'organization invitation email', () => this.mail.send(message))
  }
}

function toUserSummary({ id, name, avatarUrl }: UserSummaryWithEmail): UserSummary {
  return { id, name, avatarUrl }
}
