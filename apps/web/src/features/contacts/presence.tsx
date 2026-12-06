import { useEffect, useState } from 'react'
import { cx } from '@evalune/ui'
import type { Contact } from '@evalune/contracts'
import { timeAgo } from '@/features/notifications/notification-meta'

/** "Online", "Last seen 5 minutes ago", or "Offline" when they never connected */
export function presenceLabel(contact: Pick<Contact, 'online' | 'lastSeenAt'>, now: number): string {
  if (contact.online) return 'Online'
  if (contact.lastSeenAt) return `Last seen ${timeAgo(contact.lastSeenAt, now)}`
  return 'Offline'
}

/** The dot on the avatar's corner. */
export function PresenceDot({ online }: { online: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface transition-colors duration-300',
        online ? 'bg-leaf' : 'bg-line-strong',
      )}
    />
  )
}

/** The current time, refreshed every minute */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

/** `value`, but only once it has stopped changing for `delayMs` (so we don't search on every key). */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs)
    return () => clearTimeout(timer)
  }, [value, delayMs])
  return settled
}
