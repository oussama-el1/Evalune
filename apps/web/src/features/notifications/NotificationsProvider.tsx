import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { NotificationItem, PresenceUpdate } from '@evalune/contracts'
import { useToast, type ToastInput } from '@/components/toast/ToastProvider'
import { isSafeNext } from '@/features/auth/landing'
import { connectRealtime, refusalOf, type SocketRefusal } from '@/lib/realtime'
import { useSession } from '@/lib/session'
import { notificationsApi } from './notifications-api'

export type LiveStatus = 'connecting' | 'live' | 'offline'

export type LiveEvent =
  | { type: 'new'; item: NotificationItem } // new notification
  | { type: 'presence'; update: PresenceUpdate } // contact presence
  | { type: 'reconnected' }

interface NotificationsValue {
  status: LiveStatus
  unreadCount: number | null
  refreshUnread: () => Promise<void>
  changeUnread: (delta: number) => void
  subscribe: (listener: (event: LiveEvent) => void) => () => void
}

const NotificationsContext = createContext<NotificationsValue | null>(null)

const SESSION_ENDED: SocketRefusal[] = ['UNAUTHENTICATED', 'SESSION_EXPIRED', 'SESSION_REVOKED']

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { refresh } = useSession()
  const toast = useToast()
  const [status, setStatus] = useState<LiveStatus>('connecting')
  const [unreadCount, setUnreadCount] = useState<number | null>(null)
  const listeners = useRef(new Set<(event: LiveEvent) => void>())

  const refreshUnread = useCallback(async () => {
    try {
      setUnreadCount((await notificationsApi.unreadCount()).count)
    } catch {
    }
  }, [])

  const changeUnread = useCallback((delta: number) => {
    setUnreadCount((count) => (count === null ? count : Math.max(0, count + delta)))
  }, [])

  const subscribe = useCallback((listener: (event: LiveEvent) => void) => {
    listeners.current.add(listener)
    return () => {
      listeners.current.delete(listener)
    }
  }, [])

  useEffect(() => {
    const emit = (event: LiveEvent) => listeners.current.forEach((listener) => listener(event))
    const socket = connectRealtime()
    let connectedBefore = false

    socket.on('connect', () => {
      setStatus('live')
      void refreshUnread()
      if (connectedBefore) {
        void refresh()
        emit({ type: 'reconnected' })
      }
      connectedBefore = true
    })
    socket.on('notification:new', (item) => {
      if (!item.read) setUnreadCount((count) => (count ?? 0) + 1)
      if (changesMyOrganizations(item)) void refresh()
      toast.show(toastFor(item))
      emit({ type: 'new', item })
    })
    socket.on('presence:update', (update) => emit({ type: 'presence', update }))
    socket.on('connect_error', (error) => {
      setStatus('offline')
      const code = refusalOf(error)
      if (code && SESSION_ENDED.includes(code)) void refresh()
      else if (code === 'ORIGIN_NOT_ALLOWED') console.error('Live notifications refused: this page is not on the app origin (APP_URL).')
      // Network error, Socket.io client try to reconnect
    })
    socket.on('disconnect', (reason) => {
      setStatus(reason === 'io client disconnect' ? 'offline' : 'connecting')
      if (reason === 'io server disconnect') {
        setStatus('offline')
        void refresh()
      }
    })

    return () => {
      socket.removeAllListeners()
      socket.disconnect()
    }
  }, [refresh, refreshUnread, toast])

  const value = useMemo(
    () => ({ status, unreadCount, refreshUnread, changeUnread, subscribe }),
    [status, unreadCount, refreshUnread, changeUnread, subscribe],
  )
  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}

export function useOptionalNotifications() {
  return useContext(NotificationsContext)
}

export function useNotifications(): NotificationsValue {
  const value = useOptionalNotifications()
  if (!value) throw new Error('useNotifications() must be used inside <NotificationsProvider>.')
  return value
}

function changesMyOrganizations(item: NotificationItem): boolean {
  return item.type.startsWith('organization.')
}

function toastFor(item: NotificationItem): ToastInput {
  return {
    tone: item.category === 'alert' ? 'warning' : 'info',
    title: item.title,
    body: item.body || undefined,
    action: item.targetUrl && isSafeNext(item.targetUrl) ? { label: 'Open', to: item.targetUrl } : undefined,
  }
}
