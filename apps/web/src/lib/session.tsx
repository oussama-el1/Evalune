import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AuthSession, CurrentUser } from '@evalune/contracts'
import { api, ApiError, onSessionEnded, type ApiErrorCode } from './api'

export type SignedOutReason = 'never' | 'expired' | 'signed-out'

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
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' })
  const signingOut = useRef(false)

  const refresh = useCallback(async () => {
    const next = await loadSession()
    if (!signingOut.current) setState((current) => (current.status === 'signed-out' && next.status === 'signed-out' ? current : next))
    return next
  }, [])

  const updateUser = useCallback((user: CurrentUser) => {
    setState((current) =>
      current.status === 'signed-in' && current.session.user.id === user.id
        ? { ...current, session: { ...current.session, user } }
        : current,
    )
  }, [])

  const signOut = useCallback(async () => {
    signingOut.current = true
    try {
      try {
        await api('/auth/logout', { method: 'POST' })
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 401)) throw error
      }
      setState({ status: 'signed-out', reason: 'signed-out' })
    } finally {
      signingOut.current = false
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // A session can also end while a page is open (idle 8 h, revoked): any API call's 401 says so.
  useEffect(() => onSessionEnded((code) => setState({ status: 'signed-out', reason: reasonFor(code) })), [])

  const value = useMemo(() => ({ state, refresh, updateUser, signOut }), [state, refresh, updateUser, signOut])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

// Current Session state and helpers. Throws if used outside <SessionProvider>.
export function useSession(): SessionContextValue {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession() must be used inside <SessionProvider>.')
  return value
}

async function loadSession(): Promise<SessionState> {
  try {
    return { status: 'signed-in', session: await api<AuthSession>('/auth/session') }
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { status: 'signed-out', reason: reasonFor(error.code) }
    }
    if (error instanceof ApiError) return { status: 'unavailable', error }
    throw error
  }
}

function reasonFor(code: ApiErrorCode): SignedOutReason {
  if (code === 'SESSION_EXPIRED') return 'expired'
  if (code === 'SESSION_REVOKED') return 'signed-out'
  return 'never'
}
