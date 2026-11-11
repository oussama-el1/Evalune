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
  createdAt: true,
} satisfies Prisma.UserSelect

type CurrentUserRow = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>

/** User Row to CurrentUser Interface */
export function toCurrentUser(row: CurrentUserRow): CurrentUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatarUrl: null, // until the files module can turn avatar_file_id into a URL (US-03)
    role: row.role,
    onboarded: row.onboardedAt !== null,
    emailVerified: row.emailVerifiedAt !== null,
    createdAt: row.createdAt.toISOString(),
  }
}
