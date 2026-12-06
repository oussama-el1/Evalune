import { isSafeNext } from './landing'

const STORAGE_KEY = 'evalune.pending-sign-up'

interface PendingSignUp {
  email: string
  next: string
}

export function rememberSignUpNext(email: string, next: string | null): void {
  try {
    if (!next || !isSafeNext(next)) return localStorage.removeItem(STORAGE_KEY)
    const pending: PendingSignUp = { email: normalize(email), next }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(pending))
  } catch {
  }
}

export function takeSignUpNext(email: string): string | null {
  try {
    const pending = readPending()
    if (!pending || pending.email !== normalize(email)) return null
    localStorage.removeItem(STORAGE_KEY)
    return pending.next
  } catch {
    return null
  }
}

function readPending(): PendingSignUp | null {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return null
  const value: unknown = JSON.parse(raw)
  if (!isPendingSignUp(value)) return null
  return isSafeNext(value.next) ? value : null
}

function isPendingSignUp(value: unknown): value is PendingSignUp {
  if (typeof value !== 'object' || value === null) return false
  const { email, next } = value as Record<string, unknown>
  return typeof email === 'string' && typeof next === 'string'
}

function normalize(email: string): string {
  return email.trim().toLowerCase()
}
