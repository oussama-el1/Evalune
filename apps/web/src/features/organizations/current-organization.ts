import { useSyncExternalStore } from 'react'
import type { UserOrganization } from '@evalune/contracts'
import { useSession, type SessionState } from '@/lib/session'

const STORAGE_KEY = 'evalune.current-organization'
const listeners = new Set<() => void>()
let memoryChoice: string | null = null

/** The organization the teacher works in: the one chosen in this browser, else the first. */
export function useCurrentOrganization(): UserOrganization | null {
  const { state } = useSession()
  const chosenId = useSyncExternalStore(subscribe, readChoice, () => null)
  return pickOrganization(state, chosenId)
}

export function chooseOrganization(organizationId: string): void {
  memoryChoice = organizationId
  try {
    localStorage.setItem(STORAGE_KEY, organizationId)
  } catch {
    // Storage is blocked: the choice lasts until the page reloads.
  }
  for (const listener of listeners) listener()
}

export function pickOrganization(state: SessionState, chosenId: string | null): UserOrganization | null {
  if (state.status !== 'signed-in') return null
  const { organizations } = state.session
  return organizations.find((organization) => organization.id === chosenId) ?? organizations[0] ?? null
}

function readChoice(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return memoryChoice
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
