import { InvitationPolicy, type ExamInvitation } from '@evalune/contracts'

export type PastedKind = 'valid' | 'invalid' | 'duplicate' | 'listed'

export interface PastedAddress {
  email: string
  kind: PastedKind
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const MAX_LENGTH = 254
const INVITABLE_AGAIN = ['revoked', 'denied']

/** Splits a paste on commas, semicolons, spaces and new lines, and checks each address. */
export function readPaste(text: string, existing: ExamInvitation[]): PastedAddress[] {
  const listed = new Set(existing.filter(staysOnList).map((row) => row.email))
  const seen = new Set<string>()

  return text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((raw) => {
      const email = raw.toLowerCase()
      const kind = kindOf(email, seen, listed)
      seen.add(email)
      return { email, kind }
    })
}

function kindOf(email: string, seen: Set<string>, listed: Set<string>): PastedKind {
  if (email.length > MAX_LENGTH || !EMAIL.test(email)) return 'invalid'
  if (seen.has(email)) return 'duplicate'
  if (listed.has(email)) return 'listed'
  return 'valid'
}

function staysOnList(row: ExamInvitation): boolean {
  return !INVITABLE_AGAIN.includes(row.status) || row.startedAt !== null
}

export function validEmails(addresses: PastedAddress[]): string[] {
  return addresses.filter((address) => address.kind === 'valid').map((address) => address.email)
}

export const MAX_PER_SEND = InvitationPolicy.maxEmailsPerRequest

export function countByKind(addresses: PastedAddress[]): Record<PastedKind, number> {
  const counts: Record<PastedKind, number> = { valid: 0, invalid: 0, duplicate: 0, listed: 0 }
  for (const address of addresses) counts[address.kind] += 1
  return counts
}
