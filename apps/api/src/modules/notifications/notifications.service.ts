import { HttpStatus, Injectable } from '@nestjs/common'
import type { MarkAllReadResult, NotificationFilter, NotificationItem, NotificationPage, UnreadCount } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { RealtimeService } from './realtime.service'
import { notificationSelect, toNotificationItem } from './notifications.mapper'
import type { NotifyInput, SendAfterCommit } from './notifications.types'

export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 50
export const TITLE_MAX = 200
const BODY_MAX = 2000

/** Notifications Service. */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  // ---- For other modules ----
  async notify(tx: Prisma.TransactionClient | null, input: NotifyInput): Promise<SendAfterCommit> {
    const userIds = [...new Set(input.userIds)]
    checkInput(input, userIds)
    if (userIds.length === 0) return () => {}

    const rows = await (tx ?? this.prisma).notification.createManyAndReturn({
      data: userIds.map((userId) => ({
        userId,
        category: input.category,
        type: input.type,
        title: input.title,
        body: input.body,
        payload: input.payload,
        targetUrl: input.targetUrl ?? null,
      })),
      select: notificationSelect,
    })
    const deliveries = rows.map((row) => {
      const item = toNotificationItem(row)
      return { userId: row.userId, item: input.realtimeBody === undefined ? item : { ...item, body: input.realtimeBody } }
    })
    const send = (): void => this.realtime.push(deliveries)
    if (!tx) send()
    return tx ? send : () => {}
  }

  async list(userId: string, query: { filter?: NotificationFilter; cursor?: string; limit?: number }): Promise<NotificationPage> {
    const limit = query.limit ?? DEFAULT_PAGE_SIZE
    const after = query.cursor ? decodeCursor(query.cursor) : null
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...filterWhere(query.filter ?? 'all'),
        ...(after && {
          OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: notificationSelect,
    })
    const page = rows.slice(0, limit)
    const last = page.at(-1)
    return {
      items: page.map(toNotificationItem),
      nextCursor: rows.length > limit && last ? encodeCursor(last.createdAt, last.id) : null,
    }
  }

  async unreadCount(userId: string): Promise<UnreadCount> {
    return { count: await this.prisma.notification.count({ where: { userId, readAt: null } }) }
  }

  async markRead(userId: string, notificationId: string): Promise<NotificationItem> {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    })
    const row = await this.prisma.notification.findFirst({ where: { id: notificationId, userId }, select: notificationSelect })
    if (!row) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Notification not found.')
    return toNotificationItem(row)
  }

  async markAllRead(userId: string): Promise<MarkAllReadResult> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, readAt: null, createdAt: { lte: new Date() } },
      data: { readAt: new Date() },
    })
    return { marked: count }
  }
}

function filterWhere(filter: NotificationFilter): Prisma.NotificationWhereInput {
  switch (filter) {
    case 'unread':
      return { readAt: null }
    case 'alerts':
      return { category: 'alert' }
    case 'updates':
      return { category: { not: 'alert' } }
    default:
      return {}
  }
}

function checkInput(input: NotifyInput, userIds: string[]): void {
  const problems: string[] = []
  if (userIds.some((id) => typeof id !== 'string' || id.length === 0)) problems.push('userIds')
  if (!input.type.trim()) problems.push('type')
  if (!input.title.trim() || input.title.length > TITLE_MAX) problems.push('title')
  if (!input.body.trim() || input.body.length > BODY_MAX) problems.push('body')
  if (input.targetUrl !== undefined && !isAppPath(input.targetUrl)) problems.push('targetUrl')
  if (problems.length) throw new Error(`notify(): invalid ${problems.join(', ')} for "${input.type}"`)
}

function isAppPath(path: string): boolean {
  return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\')
}

function encodeCursor(createdAt: Date, id: string): string {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString('base64url')
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|')
  const createdAt = new Date(iso ?? '')
  if (!id || Number.isNaN(createdAt.getTime()) || !/^[0-9a-f-]{36}$/.test(id)) {
    throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'This page link is not valid. Reload the list.', {
      fieldErrors: { cursor: ['This page link is not valid. Reload the list.'] },
    })
  }
  return { createdAt, id }
}
