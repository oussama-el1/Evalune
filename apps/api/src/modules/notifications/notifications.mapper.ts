import type { NotificationItem } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

export const notificationSelect = {
  id: true,
  userId: true,
  category: true,
  type: true,
  title: true,
  body: true,
  payload: true,
  targetUrl: true,
  readAt: true,
  createdAt: true,
} as const satisfies Prisma.NotificationSelect

export type NotificationRow = Prisma.NotificationGetPayload<{ select: typeof notificationSelect }>

export function toNotificationItem(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    category: row.category,
    type: row.type,
    title: row.title,
    body: row.body,
    payload: (row.payload as Record<string, unknown> | null) ?? null,
    targetUrl: row.targetUrl,
    read: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
  }
}
