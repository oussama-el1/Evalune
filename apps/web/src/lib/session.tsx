import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AuthSession, AuthSessionState, CurrentUser, SignedOutReason as ServerSignedOutReason } from '@evalune/contracts'
import {
  advanceAuthenticationGeneration, api, ApiError, beginAuthenticationOperation, endAuthenticationGeneration, getAuthenticationGeneration,
  onSessionEnded, type ApiErrorCode,
} from './api'
import { clearAllImports } from '@/features/import/import-storage'

export type SignedOutReason = 'never' | 'expired' | 'signed-out'
type SignOutOutcome = { status: 'signed-out'; isCurrent: () => boolean } | { status: 'superseded' }

/** What the app knows about the visitor. */
export type SessionState =
  | { status: 'loading' }
  | { status: 'signed-out'; reason: SignedOutReason }
  | { status: 'signed-in'; session: AuthSession }
  | { status: 'unavailable'; error: ApiError }

interface SessionContextValue {
  state: SessionState
  refresh: () => Promise<SessionState>
  updateUser: (user: CurrentUser) => void
  signOut: () => Promise<SignOutOutcome>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' })
  const currentState = useRef(state)
  const signingOut = useRef<{ generationId: number } | null>(null)
  const nextRefresh = useRef(0)
  const lastAuthoritativeRefresh = useRef(0)

  const publish = useCallback((next: SessionState) => {
    if (endsSignedInData(currentState.current, next)) clearAllImports()
    currentState.current = next
    setState(next)
  }, [])

  const refresh = useCallback(async () => {
    const requestId = ++nextRefresh.current
    const generation = getAuthenticationGeneration()
    const restoration = generation.ended ? beginAuthenticationOperation() : null
    const next = await loadSession()
    const current = currentState.current
    if (generation !== getAuthenticationGeneration()) return current
    if (next.status === 'signed-out') {
      lastAuthoritativeRefresh.current = Math.max(requestId, lastAuthoritativeRefresh.current)
      endAuthenticationGeneration()
      if (current.status === 'signed-out') return current
    } else {
      if (signingOut.current?.generationId === generation.id) return current
      // A transport failure does not supersede an earlier authoritative response.
      if (requestId < lastAuthoritativeRefresh.current) return current
      // A background check that cannot reach the server must not hide a signed-in page.
      if (next.status === 'unavailable' && current.status === 'signed-in') return current
      if (next.status === 'signed-in') {
        if (restoration && !restoration.complete('active')) return current
        // A verified refresh can observe a different account after a sign-in in another tab.
        if (!restoration && current.status === 'signed-in' && current.session.user.id !== next.session.user.id) {
          advanceAuthenticationGeneration()
        }
        lastAuthoritativeRefresh.current = requestId
      }
    }
    publish(next)
    return next
  }, [publish])

  const updateUser = useCallback((user: CurrentUser) => {
    const current = currentState.current
    if (current.status === 'signed-in' && current.session.user.id === user.id) {
      publish({ ...current, session: { ...current.session, user } })
    }
  }, [publish])

  const signOut = useCallback(async (): Promise<SignOutOutcome> => {
    const operation = beginAuthenticationOperation()
    const generationId = getAuthenticationGeneration().id
    const pending = { generationId }
    signingOut.current = pending
    try {
      try {
        await api('/auth/logout', { method: 'POST' })
      } catch (error) {
        if (operation.isSuperseded() || getAuthenticationGeneration().id !== generationId) return { status: 'superseded' }
        if (!(error instanceof ApiError && error.status === 401)) throw error
      }
      const currentGeneration = getAuthenticationGeneration()
      if (currentGeneration.id !== generationId) return { status: 'superseded' }
      const isCurrent = operation.complete('ended')
      if (!isCurrent) return { status: 'superseded' }
      // A current 401 may have already ended this session while logout was pending.
      if (!currentGeneration.ended || currentState.current.status !== 'signed-out') {
        publish({ status: 'signed-out', reason: 'signed-out' })
      }
      return { status: 'signed-out', isCurrent }
    } finally {
      if (signingOut.current === pending) signingOut.current = null
    }
  }, [publish])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // A session can also end while a page is open (idle 8 h, revoked): any API call's 401 says so.
  useEffect(() => onSessionEnded((code) => publish({ status: 'signed-out', reason: reasonFor(code) })), [publish])

  const value = useMemo(() => ({ state, refresh, updateUser, signOut }), [state, refresh, updateUser, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

// Current Session state and helpers. Throws if used outside <SessionProvider>.
export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession() must be used inside <SessionProvider>.')
  return value
}

function endsSignedInData(current: SessionState, next: SessionState): boolean {
  if (next.status === 'signed-out') return true
  return current.status === 'signed-in' && next.status === 'signed-in' && current.session.user.id !== next.session.user.id
}

async function loadSession(): Promise<SessionState> {
  try {
    const answer = await api<AuthSessionState>('/auth/session')
    if (answer.user === null) return { status: 'signed-out', reason: signedOutReason(answer.reason) }
    return { status: 'signed-in', session: answer }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { status: 'signed-out', reason: reasonFor(error.code) }
    }
    if (error instanceof ApiError) return { status: 'unavailable', error }
    throw error
  }
}

function signedOutReason(reason: ServerSignedOutReason): SignedOutReason {
  if (reason === 'expired') return 'expired'
  if (reason === 'revoked') return 'signed-out'
  return 'never'
}

function reasonFor(code: ApiErrorCode): SignedOutReason {
  if (code === 'SESSION_EXPIRED') return 'expired'
  if (code === 'SESSION_REVOKED') return 'signed-out'
  return 'never'
}
