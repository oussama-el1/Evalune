import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthSession } from '@evalune/contracts'
import { api, ApiError } from './api'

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
  signOut: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' })

  const refresh = useCallback(async () => {
    const next = await loadSession()
    setState(next)
    return next
  }, [])

  const signOut = useCallback(async () => {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error
    }
    setState({ status: 'signed-out', reason: 'signed-out' })
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo(() => ({ state, refresh, signOut }), [state, refresh, signOut])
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
      const reason: SignedOutReason = error.code === 'SESSION_EXPIRED' ? 'expired' : error.code === 'SESSION_REVOKED' ? 'signed-out' : 'never'
      return { status: 'signed-out', reason }
    }
    if (error instanceof ApiError) return { status: 'unavailable', error }
    throw error
  }
}
