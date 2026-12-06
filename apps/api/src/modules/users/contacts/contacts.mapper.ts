import type { ContactRelation } from '@evalune/contracts'
import type { Prisma } from '../../../generated/prisma/client'

export const contactUserSelect = {
  id: true,
  name: true,
  avatarFileId: true,
} satisfies Prisma.UserSelect

export type ContactUserRow = Prisma.UserGetPayload<{ select: typeof contactUserSelect }>

/** Users who can be found and asked */
export const contactableUser = {
  role: { not: 'admin' },
  status: 'active',
  deletedAt: null,
  emailVerifiedAt: { not: null },
} satisfies Prisma.UserWhereInput

export type ContactRow = { userId: string; contactId: string; status: 'pending' | 'accepted' }

export function relationsFrom(meId: string, rows: ContactRow[]): Map<string, ContactRelation> {
  const relations = new Map<string, ContactRelation>()
  for (const row of rows) {
    const iAsked = row.userId === meId
    const otherId = iAsked ? row.contactId : row.userId
    relations.set(otherId, relationOf(row, iAsked))
  }
  return relations
}

function relationOf(row: ContactRow, iAsked: boolean): ContactRelation {
  if (row.status === 'accepted') return 'contact'
  return iAsked ? 'sent' : 'incoming'
}
