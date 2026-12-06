import type { MarkAllReadResult, NotificationFilter, NotificationItem, NotificationPage, UnreadCount } from '@evalune/contracts'
import { api } from '@/lib/api'

export const notificationsApi = {
  unreadCount: () => api<UnreadCount>('/notifications/unread-count'),

  list: ({ filter, cursor, limit }: { filter?: NotificationFilter; cursor?: string; limit?: number } = {}) => {
    const query = new URLSearchParams()
    if (filter) query.set('filter', filter)
    if (cursor) query.set('cursor', cursor)
    if (limit) query.set('limit', String(limit))
    const text = query.toString()
    return api<NotificationPage>(`/notifications${text ? `?${text}` : ''}`)
  },

  markRead: (id: string, signal?: AbortSignal) => api<NotificationItem>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH', signal }),

  markAllRead: () => api<MarkAllReadResult>('/notifications/mark-all-read', { method: 'POST' }),
}
