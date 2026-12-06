import { createHash, randomBytes } from 'node:crypto'

/** 32 random bytes, written as 43 URL-safe characters. */
export function newInvitationToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}
