import { Injectable } from '@nestjs/common'
import type { ContactCandidateList, UserSummary } from '@evalune/contracts'
import { PrismaService } from '../../../prisma/prisma.service'
import { FilesService } from '../../files/files.service'
import { normalizeEmail } from '../email'
import { UserSearchPolicy } from './contact-rules'
import { contactableUser, contactUserSelect, escapeLike, relationsFrom, type ContactUserRow } from './contacts.mapper'

/** Contacts Service. */
@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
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
    const relations = await this.relationsWith(meId, users.map((user) => user.id))
    const items = users.map((user) => ({
      user: this.toSummary(user),
      relation: relations.get(user.id) ?? 'none',
    }))
    return { items }
  }

  private async relationsWith(meId: string, otherIds: string[]) {
    if (otherIds.length === 0) return new Map()
    const rows = await this.prisma.contact.findMany({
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

  private toSummary(row: ContactUserRow): UserSummary {
    const avatarUrl = row.avatarFileId ? this.files.getDownloadUrl(row.avatarFileId) : null
    return { id: row.id, name: row.name, avatarUrl }
  }
}
