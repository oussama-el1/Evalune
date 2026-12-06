import type { CurrentUser } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

/**
 * The columns a CurrentUser is built from.
 */
export const currentUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  onboardedAt: true,
  emailVerifiedAt: true,
  avatarFileId: true,
  createdAt: true,
} satisfies Prisma.UserSelect

export type CurrentUserRow = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>


export const summarySelect = {
  id: true,
  name: true,
  email: true,
  avatarFileId: true,
} satisfies Prisma.UserSelect

export type SummaryRow = Prisma.UserGetPayload<{ select: typeof summarySelect }>


export function toCurrentUser(row: CurrentUserRow, avatarUrl: string | null): CurrentUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl,
    role: row.role,
    onboarded: row.onboardedAt !== null,
    emailVerified: row.emailVerifiedAt !== null,
    createdAt: row.createdAt.toISOString(),
  }
}
