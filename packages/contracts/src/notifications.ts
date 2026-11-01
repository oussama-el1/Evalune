// Notifications (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const NotificationCategory = {
  invite: 'invite',
  alert: 'alert',
  update: 'update',
  result: 'result',
  message: 'message',
} as const
export type NotificationCategory = (typeof NotificationCategory)[keyof typeof NotificationCategory]
