import type {
  MAX_INVITES_PER_REQUEST as ContractMaxInvites,
  OrganizationNamePolicy as ContractNamePolicy,
} from '@evalune/contracts'

/** Organization name: 3 to 100 characters after trimming (O8). */
export const OrganizationNamePolicy = { minLength: 3, maxLength: 100 } as const satisfies typeof ContractNamePolicy

/** Most addresses one invitation request may hold (O13). */
export const MAX_INVITES_PER_REQUEST = 20 satisfies typeof ContractMaxInvites

/** A teacher invitation link works for 7 days. */
export const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000
