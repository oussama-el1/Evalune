import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { navigate } from './router'
import { seedNotifications, type Notice } from '../data/sample'

export type Role = 'admin' | 'owner' | 'member' | 'student' | 'visitor'
type Toast = { id: number; title: string; body?: string; tone: 'success' | 'info' | 'warning' | 'error'; action?: { label: string; to: string } }

type Store = {
  role: Role; setRole: (r: Role) => void
  toasts: Toast[]; dismiss: (id: number) => void
  notify: (t: Omit<Toast, 'id'> & { record?: boolean; to?: string }) => void
  notices: Notice[]; markRead: (id: string) => void; markAll: () => void
}
const Ctx = createContext<Store>(null as unknown as Store)
export const useStore = () => useContext(Ctx)

let seq = 1
export function StoreProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>(() => (localStorage.getItem('ev-role') as Role) || 'owner')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [notices, setNotices] = useState<Notice[]>(seedNotifications)
  const dismiss = useCallback((id: number) => setToasts(t => t.filter(x => x.id !== id)), [])
  const notify: Store['notify'] = useCallback(({ record = true, to, ...t }) => {
    const id = seq++
    setToasts(list => [...list.slice(-3), { id, ...t }])
    setTimeout(() => dismiss(id), 5200)
    if (record) setNotices(n => [{ id: 'n' + id, title: t.title, body: t.body || '', time: 'Just now', unread: true, kind: t.tone === 'error' ? 'alert' : 'update', to: to || '/notifications' }, ...n])
  }, [dismiss])
  return (
    <Ctx.Provider value={{
      role, setRole: r => { localStorage.setItem('ev-role', r); setRole(r) },
      toasts, dismiss, notify, notices,
      markRead: id => setNotices(n => n.map(x => x.id === id ? { ...x, unread: false } : x)),
      markAll: () => setNotices(n => n.map(x => ({ ...x, unread: false }))),
    }}>{children}</Ctx.Provider>
  )
}

export function homeFor(role: Role) {
  return { admin: '/admin', owner: '/teacher', member: '/teacher', student: '/student', visitor: '/' }[role]
}
export function signInAs(role: Role, setRole: (r: Role) => void) { setRole(role); navigate(homeFor(role)) }
