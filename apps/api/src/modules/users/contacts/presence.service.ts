import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import type { PresenceUpdate } from '@evalune/contracts'
import { PrismaService } from '../../../prisma/prisma.service'
import { REDIS_CLIENT, type RedisClient } from '../../../redis/redis.constants'
import { RealtimeService, type SocketListener } from '../../notifications/realtime.service'

const KEY_PREFIX = 'presence:'

const presenceKey = (userId: string): string => KEY_PREFIX + userId

@Injectable()
export class PresenceService implements OnModuleInit, SocketListener {
  private readonly logger = new Logger(PresenceService.name)

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.clearLeftovers()
    this.realtime.addSocketListener(this)
  }

  async onlineAmong(userIds: string[]): Promise<Set<string>> {
    const counts = await Promise.all(userIds.map((userId) => this.redis.sCard(presenceKey(userId))))
    return new Set(userIds.filter((_, index) => counts[index] > 0))
  }

  async isOnline(userId: string): Promise<boolean> {
    return (await this.redis.sCard(presenceKey(userId))) > 0
  }

  /** First socket of this user - online */
  async socketOpened(userId: string, socketId: string): Promise<void> {
    const key = presenceKey(userId)
    // MULTI: the add and the count run together, so two tabs opening at once can't both see "1".
    const [, count] = await this.redis.multi().sAdd(key, socketId).sCard(key).exec()
    if (Number(count) !== 1) return

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { lastSeenAt: true } })
    await this.announce({ userId, online: true, lastSeenAt: user?.lastSeenAt?.toISOString() ?? null })
  }

  /** Last socket of this user closed - offline */
  async socketClosed(userId: string, socketId: string): Promise<void> {
    const key = presenceKey(userId)
    const [removed, count] = await this.redis.multi().sRem(key, socketId).sCard(key).exec()
    if (Number(removed) !== 1 || Number(count) !== 0) return

    const lastSeenAt = new Date()
    await this.prisma.user.updateMany({ where: { id: userId }, data: { lastSeenAt } })
    await this.announce({ userId, online: false, lastSeenAt: lastSeenAt.toISOString() })
  }

  /** `presence:update` to contacts. */
  private async announce(update: PresenceUpdate): Promise<void> {
    const watchers = await this.prisma.contact.findMany({
      where: { contactId: update.userId, status: 'accepted' },
      select: { userId: true },
    })
    this.realtime.pushPresence(watchers.map((row) => row.userId), update)
  }

  /** Sockets never survive a restart */
  private async clearLeftovers(): Promise<void> {
    let deleted = 0
    for await (const keys of this.redis.scanIterator({ MATCH: `${KEY_PREFIX}*`, COUNT: 100 })) {
      if (keys.length === 0) continue
      deleted += await this.redis.unlink(keys)
    }
    if (deleted > 0) this.logger.log(`Cleared ${deleted} presence sets left by the previous run`)
  }
}
