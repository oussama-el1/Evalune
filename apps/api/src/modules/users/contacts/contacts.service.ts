import { Injectable } from '@nestjs/common'
import type {
  Contact,
  ContactCandidateList,
  ContactPage,
  ContactRelation,
  ContactRequest,
  ContactRequestDirection,
  ContactRequestPage,
  ContactRoleFilter,
  UserSummary,
} from '@evalune/contracts'
import type { Prisma } from '../../../generated/prisma/client'
import { isUniqueViolation } from '../../../prisma/prisma-errors'
import { PrismaService } from '../../../prisma/prisma.service'
import { escapeLike } from '../../../common/search/escape-like'
import { FilesService } from '../../files/files.service'
import { NotificationsService } from '../../notifications/notifications.service'
import { normalizeEmail } from '../email'
import {
  cannotAddYourself,
  contactExists,
  contactNotFound,
  contactNotInvitable,
  contactRequestExists,
  contactRequestIncoming,
  contactRequestNotFound,
  userNotFound,
} from './contact-errors'
import { CONTACTS_PAGE_SIZE, UserSearchPolicy } from './contact-rules'
import {
  decodeContactsCursor,
  decodeRequestsCursor,
  encodeContactsCursor,
  encodeRequestsCursor,
  type ContactsCursor,
} from './contacts-cursor'
import {
  contactableUser,
  contactUserSelect,
  relationsFrom,
  type ContactUserRow,
} from './contacts.mapper'
import { PresenceService } from './presence.service'

type Db = Prisma.TransactionClient | PrismaService

/** Contacts Service. */
@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    private readonly notifications: NotificationsService,
    private readonly presence: PresenceService,
  ) {}

  /** Search people by name or email to add to contact */
  async search(meId: string, query: string): Promise<ContactCandidateList> {
    const users = await this.prisma.user.findMany({
      where: {
        ...contactableUser,
        id: { not: meId },
        OR: [{ email: normalizeEmail(query) }, { name: { startsWith: escapeLike(query), mode: 'insensitive' } }],
      },
      select: contactUserSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: UserSearchPolicy.maxResults,
    })
    const relations = await this.relationsWith(this.prisma, meId, users.map((user) => user.id))
    const items = users.map((user) => ({
      user: this.toSummary(user),
      relation: relations.get(user.id) ?? 'none',
    }))
    return { items }
  }

  /** `GET /contacts`. */
  async list(meId: string, options: { query?: string; role?: ContactRoleFilter; cursor?: string }): Promise<ContactPage> {
    const after = options.cursor ? decodeContactsCursor(options.cursor) : null
    const nameFilter = options.query ? { name: { contains: escapeLike(options.query), mode: 'insensitive' as const } } : {}
    const roleFilter = options.role ? { role: options.role } : {}

    const rows = await this.prisma.contact.findMany({
      where: {
        userId: meId,
        status: 'accepted',
        contact: { ...contactableUser, ...nameFilter, ...roleFilter },
        ...(after && startAfter(after)),
      },
      orderBy: [{ contact: { name: 'asc' } }, { contactId: 'asc' }],
      take: CONTACTS_PAGE_SIZE + 1,
      select: { updatedAt: true, contact: { select: { ...contactUserSelect, lastSeenAt: true } } },
    })

    const page = rows.slice(0, CONTACTS_PAGE_SIZE)
    const last = page.at(-1)
    const hasMore = rows.length > CONTACTS_PAGE_SIZE
    const online = await this.presence.onlineAmong(page.map((row) => row.contact.id))
    return {
      items: page.map((row) => this.toContact(row.contact, row.updatedAt, online.has(row.contact.id))),
      nextCursor: hasMore && last ? encodeContactsCursor({ name: last.contact.name, id: last.contact.id }) : null,
    }
  }

  async invitableEmails(meId: string, userIds: string[], role: ContactRoleFilter): Promise<string[]> {
    const ids = [...new Set(userIds)]
    const rows = await this.prisma.contact.findMany({
      where: { userId: meId, status: 'accepted', contactId: { in: ids }, contact: { ...contactableUser, role } },
      select: { contact: { select: { email: true } } },
    })
    if (rows.length !== ids.length) throw contactNotInvitable()
    return rows.map((row) => row.contact.email)
  }

  /** `GET /contacts/requests` - incoming/sent */
  async listRequests(meId: string, direction: ContactRequestDirection, cursor?: string): Promise<ContactRequestPage> {
    const beforeId = cursor ? decodeRequestsCursor(cursor) : null
    const sent = direction === 'sent'
    const whose = sent ? { userId: meId, contact: contactableUser } : { contactId: meId, user: contactableUser }

    const rows = await this.prisma.contact.findMany({
      where: { status: 'pending', ...whose, ...(beforeId && { id: { lt: beforeId } }) },
      orderBy: { id: 'desc' },
      take: CONTACTS_PAGE_SIZE + 1,
      select: { id: true, createdAt: true, user: { select: contactUserSelect }, contact: { select: contactUserSelect } },
    })

    const page = rows.slice(0, CONTACTS_PAGE_SIZE)
    const last = page.at(-1)
    const hasMore = rows.length > CONTACTS_PAGE_SIZE
    return {
      items: page.map((row) => ({
        user: this.toSummary(sent ? row.contact : row.user),
        direction,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: hasMore && last ? encodeRequestsCursor(last.id) : null,
    }
  }

  /** `POST /contacts` */
  async sendRequest(meId: string, targetId: string): Promise<ContactRequest> {
    if (targetId === meId) throw cannotAddYourself()
    const target = await this.findContactable(targetId)
    if (!target) throw userNotFound()
    const me = await this.nameOf(meId)

    const { createdAt, sendNotification } = await this.prisma.$transaction(async (tx) => {
      await this.assertCanAsk(tx, meId, targetId)
      const row = await this.createRequest(tx, meId, targetId)
      const sendNotification = await this.notifications.notify(tx, {
        userIds: [targetId],
        category: 'invite',
        type: 'contact.requested',
        title: `${me} wants to add you as a contact`,
        body: 'Accept or decline the request in Contacts.',
        payload: { userId: meId },
        targetUrl: '/contacts?tab=incoming',
      })
      return { createdAt: row.createdAt, sendNotification }
    })

    sendNotification()
    return { user: this.toSummary(target), direction: 'sent', createdAt: createdAt.toISOString() }
  }

  /** Accept incoming request */
  async acceptRequest(meId: string, otherId: string): Promise<Contact> {
    const other = await this.findContactable(otherId)
    if (!other) throw contactRequestNotFound()
    const me = await this.nameOf(meId)

    const { since, sendNotification } = await this.prisma.$transaction(async (tx) => {
      const accepted = await tx.contact.updateMany({
        where: { userId: otherId, contactId: meId, status: 'pending' },
        data: { status: 'accepted' },
      })
      if (accepted.count === 0) throw contactRequestNotFound()

      const mine = await tx.contact.upsert({
        where: { userId_contactId: { userId: meId, contactId: otherId } },
        create: { userId: meId, contactId: otherId, status: 'accepted' },
        update: { status: 'accepted' },
        select: { updatedAt: true },
      })
      const sendNotification = await this.notifications.notify(tx, {
        userIds: [otherId],
        category: 'update',
        type: 'contact.accepted',
        title: `${me} accepted your contact request`,
        body: 'You can now see when they are online.',
        payload: { userId: meId },
        targetUrl: '/contacts',
      })
      return { since: mine.updatedAt, sendNotification }
    })

    sendNotification()
    return this.toContact(other, since, await this.presence.isOnline(otherId))
  }

  /** Decline incoming request */
  async declineRequest(meId: string, otherId: string): Promise<void> {
    const { count } = await this.prisma.contact.deleteMany({
      where: { userId: otherId, contactId: meId, status: 'pending' },
    })
    if (count === 0) throw contactRequestNotFound()
  }

  /** Cancel request */
  async cancelRequest(meId: string, otherId: string): Promise<void> {
    const { count } = await this.prisma.contact.deleteMany({
      where: { userId: meId, contactId: otherId, status: 'pending' },
    })
    if (count === 0) throw contactRequestNotFound()
  }

  /** Remove a contact */
  async removeContact(meId: string, otherId: string): Promise<void> {
    const { count } = await this.prisma.contact.deleteMany({
      where: {
        status: 'accepted',
        OR: [
          { userId: meId, contactId: otherId },
          { userId: otherId, contactId: meId },
        ],
      },
    })
    if (count === 0) throw contactNotFound()
  }

  private async assertCanAsk(tx: Db, meId: string, targetId: string): Promise<void> {
    const relations = await this.relationsWith(tx, meId, [targetId])
    const relation: ContactRelation = relations.get(targetId) ?? 'none'
    if (relation === 'contact') throw contactExists()
    if (relation === 'sent') throw contactRequestExists()
    if (relation === 'incoming') throw contactRequestIncoming()
  }

  private async createRequest(tx: Db, meId: string, targetId: string) {
    try {
      return await tx.contact.create({
        data: { userId: meId, contactId: targetId },
        select: { createdAt: true },
      })
    } catch (error) {
      if (isUniqueViolation(error)) throw contactRequestExists()
      throw error
    }
  }

  /** relations with others */
  private async relationsWith(db: Db, meId: string, otherIds: string[]): Promise<Map<string, ContactRelation>> {
    if (otherIds.length === 0) return new Map()
    const rows = await db.contact.findMany({
      where: {
        OR: [
          { userId: meId, contactId: { in: otherIds } },
          { userId: { in: otherIds }, contactId: meId },
        ],
      },
      select: { userId: true, contactId: true, status: true },
    })
    return relationsFrom(meId, rows)
  }

  private findContactable(userId: string) {
    return this.prisma.user.findFirst({
      where: { id: userId, ...contactableUser },
      select: { ...contactUserSelect, lastSeenAt: true },
    })
  }

  private async nameOf(userId: string): Promise<string> {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } })
    return row.name
  }

  private toContact(row: ContactUserRow & { lastSeenAt: Date | null }, since: Date, online: boolean): Contact {
    return {
      user: this.toSummary(row),
      online,
      lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
      createdAt: since.toISOString(),
    }
  }

  private toSummary(row: ContactUserRow): UserSummary {
    const avatarUrl = row.avatarFileId ? this.files.getDownloadUrl(row.avatarFileId) : null
    return { id: row.id, name: row.name, avatarUrl }
  }
}

function startAfter(after: ContactsCursor): Prisma.ContactWhereInput {
  return {
    OR: [
      { contact: { name: { gt: after.name } } },
      { contact: { name: after.name }, contactId: { gt: after.id } },
    ],
  }
}
