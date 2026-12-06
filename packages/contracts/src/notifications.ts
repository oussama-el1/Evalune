import type { PresenceUpdate } from './contacts'

// Notifications (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const NotificationCategory = {
  invite: 'invite',
  alert: 'alert',
  update: 'update',
  result: 'result',
  message: 'message',
} as const
export type NotificationCategory = (typeof NotificationCategory)[keyof typeof NotificationCategory]

export interface NotificationItem {
  id: string
  category: NotificationCategory
  type: string
  title: string
  body: string
  payload: Record<string, unknown> | null
  targetUrl: string | null
  read: boolean
  createdAt: string
}

export const NotificationFilter = {
  all: 'all',
  unread: 'unread',
  alerts: 'alerts',
  updates: 'updates',
} as const
export type NotificationFilter = (typeof NotificationFilter)[keyof typeof NotificationFilter]

export interface NotificationPage {
  items: NotificationItem[]
  nextCursor: string | null
}

export interface UnreadCount {
  count: number
}

export interface MarkAllReadResult {
  marked: number
}

export interface ServerToClientEvents {
  'exam:intervention': (update: { attemptId: string }) => void
  'monitor:update': (update: { examId: string }) => void
  'notification:new': (item: NotificationItem) => void
  'presence:update': (update: PresenceUpdate) => void
}
