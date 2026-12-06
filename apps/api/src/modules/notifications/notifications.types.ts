import type { NotificationCategory } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

export interface NotifyInput {
  userIds: string[]
  category: NotificationCategory
  type: string
  title: string
  body: string
  realtimeBody?: string
  payload?: Prisma.InputJsonObject
  targetUrl?: string
}

export type SendAfterCommit = () => void
