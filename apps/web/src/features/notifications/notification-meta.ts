import type { NotificationCategory, NotificationItem } from '@evalune/contracts'
import type { IconName } from '@evalune/ui'
import { isSafeNext } from '@/features/auth/landing'

export const CATEGORY_ICON: Record<NotificationCategory, IconName> = {
  alert: 'alert',
  update: 'info',
  invite: 'invite',
  result: 'results',
  message: 'message',
}

export function notificationHref(item: NotificationItem): string {
  return item.targetUrl && isSafeNext(item.targetUrl) ? item.targetUrl : '/notifications'
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' })
const STEPS: [limit: number, unit: Intl.RelativeTimeFormatUnit, seconds: number][] = [
  [60 * 60, 'minute', 60],
  [24 * 60 * 60, 'hour', 60 * 60],
  [7 * 24 * 60 * 60, 'day', 24 * 60 * 60],
]

export function timeAgo(iso: string, now = Date.now()): string {
  const seconds = Math.round((now - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  for (const [limit, unit, size] of STEPS) {
    if (seconds < limit) return relative.format(-Math.floor(seconds / size), unit)
  }
  return shortDate.format(new Date(iso))
}
