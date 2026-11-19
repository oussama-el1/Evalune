import type { UserOrganization } from '@evalune/contracts'
import type { SessionState } from '@/lib/session'

export function currentOrganization(state: SessionState): UserOrganization | null {
  if (state.status !== 'signed-in') return null
  return state.session.organizations[0] ?? null
}
