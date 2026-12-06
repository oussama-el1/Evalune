import type { OAuthOutcome, OAuthProvider } from '@evalune/contracts'
import { OAUTH_SEGMENTS } from './oauth.config'

const MAX_NEXT_LENGTH = 2048
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/

export function providerFromSegment(segment: string): OAuthProvider | null {
  if (segment === OAUTH_SEGMENTS.google) return 'google'
  if (segment === OAUTH_SEGMENTS.forty_two) return 'forty_two'
  return null
}

export function safeNextPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_NEXT_LENGTH) return null
  if (!value.startsWith('/')) return null
  if (value.startsWith('//') || value.startsWith('/\\')) return null
  if (CONTROL_CHARACTER.test(value)) return null
  return value
}

export function oauthPagePath(provider: OAuthProvider, outcome: OAuthOutcome, query: Record<string, string> = {}): string {
  const path = `/oauth/${OAUTH_SEGMENTS[provider]}/${outcome}`
  const search = new URLSearchParams(query).toString()
  return search ? `${path}?${search}` : path
}
