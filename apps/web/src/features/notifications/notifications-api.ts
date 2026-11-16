import type { UnreadCount } from '@evalune/contracts'
import { api } from '@/lib/api'

export const notificationsApi = {
  unreadCount: () => api<UnreadCount>('/notifications/unread-count'),
}
