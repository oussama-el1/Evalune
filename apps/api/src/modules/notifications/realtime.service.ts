import { Injectable, Logger } from '@nestjs/common'
import type { Server, Socket } from 'socket.io'
import type { NotificationItem, PresenceUpdate, ServerToClientEvents } from '@evalune/contracts'

export interface SocketData {
  userId: string
  sessionId: string
  /** Set only by the authenticated Attempt connection owner. */
  examAttemptId?: string
}

export type RealtimeServer = Server<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>
export type RealtimeSocket = Socket<Record<string, never>, ServerToClientEvents, Record<string, never>, SocketData>

export const userRoom = (userId: string): string => `user:${userId}`
export const sessionRoom = (sessionId: string): string => `session:${sessionId}`

/**
 * Told about every socket that opens or closes
 */
export interface SocketListener {
  socketOpened(userId: string, socketId: string): Promise<void>
  socketClosed(userId: string, socketId: string): Promise<void>
}

@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name)
  private server: RealtimeServer | null = null
  private readonly listeners: SocketListener[] = []

  attach(server: RealtimeServer): void {
    this.server = server
  }

  addSocketListener(listener: SocketListener): void {
    this.listeners.push(listener)
  }

  /** Called by the gateway. */
  async socketOpened(userId: string, socketId: string): Promise<void> {
    await this.tellListeners('socketOpened', (listener) => listener.socketOpened(userId, socketId))
  }

  async socketClosed(userId: string, socketId: string): Promise<void> {
    await this.tellListeners('socketClosed', (listener) => listener.socketClosed(userId, socketId))
  }

  /** `presence:update` to the room of each user in `userIds`. */
  pushPresence(userIds: string[], update: PresenceUpdate): void {
    if (!this.server || userIds.length === 0) return
    try {
      this.server.to(userIds.map(userRoom)).emit('presence:update', update)
    } catch (error) {
      this.logger.warn(`Presence push for ${update.userId} failed: ${error instanceof Error ? error.message : error}`)
    }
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

  private async tellListeners(event: string, call: (listener: SocketListener) => Promise<void>): Promise<void> {
    for (const listener of this.listeners) {
      try {
        await call(listener)
      } catch (error) {
        this.logger.warn(`Socket listener ${event} failed: ${error instanceof Error ? error.message : error}`)
      }
    }
  }
}
