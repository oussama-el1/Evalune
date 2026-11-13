import { Injectable, Logger } from '@nestjs/common'
import type { Server } from 'socket.io'
import type { NotificationItem, ServerToClientEvents } from '@evalune/contracts'

export const userRoom = (userId: string): string => `user:${userId}`

@Injectable()
export class LiveNotifications {
  private readonly logger = new Logger(LiveNotifications.name)
  private server: Server<Record<string, never>, ServerToClientEvents> | null = null

  attach(server: Server<Record<string, never>, ServerToClientEvents>): void {
    this.server = server
  }

  push(deliveries: { userId: string; item: NotificationItem }[]): void {
    if (!this.server) return
    for (const { userId, item } of deliveries) {
      try {
        this.server.to(userRoom(userId)).emit('notification:new', item)
      } catch (error) {
        this.logger.warn(`Live push to ${userId} failed: ${error instanceof Error ? error.message : error}`)
      }
    }
  }
}
