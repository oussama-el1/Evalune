import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import type { InviteTeachersResult, OrganizationInvitation, UserSummary } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { runInBackground } from '../auth/background'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { MailService } from '../notifications/mail/mail.service'
import { NotificationsService } from '../notifications/notifications.service'
import { UsersService } from '../users/users.service'
import type { UserSummaryWithEmail } from '../users/users.types'
import { organizationInvitationEmail } from './emails/organization-invitation-email'
import { hashInvitationToken, newInvitationToken } from './invitation-token'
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
        throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Invitation not found.')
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
    if (!summary) throw new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Account not found.')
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
