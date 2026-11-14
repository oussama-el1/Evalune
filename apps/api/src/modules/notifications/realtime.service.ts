import { Injectable, Logger } from '@nestjs/common'
import type { Server, Socket } from 'socket.io'
import type { NotificationItem, ServerToClientEvents } from '@evalune/contracts'

export interface SocketData {
  userId: string
  sessionId: string
}

export type RealtimeServer = Server<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>
export type RealtimeSocket = Socket<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>

export const userRoom = (userId: string): string => `user:${userId}`
export const sessionRoom = (sessionId: string): string => `session:${sessionId}`

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name)
  private server: RealtimeServer | null = null

  attach(server: RealtimeServer): void {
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

  disconnectSession(sessionId: string): void {
    this.server?.in(sessionRoom(sessionId)).disconnectSockets(true)
  }

  disconnectUser(userId: string): void {
    this.server?.in(userRoom(userId)).disconnectSockets(true)
  }
}
