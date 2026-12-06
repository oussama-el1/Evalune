import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { WebSocketGateway, type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit } from '@nestjs/websockets'
import type { Request } from 'express'
import { REDIS_CLIENT, type RedisClient } from '../../../redis/redis.constants'
import { SESSION_KEY_PREFIX } from '../../auth/session/session.config'
import { createSessionMiddleware } from '../../auth/session/session.middleware'
import { UsersService } from '../../users/users.service'
import { RealtimeService, sessionRoom, userRoom, type RealtimeServer, type RealtimeSocket } from '../realtime.service'
import { hasSessionCookie, isAllowedOrigin, onHandshakeOnly, refuse } from './socket-auth'

const RECHECK_MS = 5 * 60 * 1000
const MAX_SOCKETS_PER_USER = 10

@WebSocketGateway({
  serveClient: false,
  maxHttpBufferSize: 16 * 1024,
})

export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy {
  private readonly logger = new Logger(RealtimeGateway.name)
  private readonly appOrigin: string
  private server?: RealtimeServer
  private recheckTimer?: NodeJS.Timeout

  constructor(
    private readonly config: ConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly users: UsersService,
    private readonly realtime: RealtimeService,
  ) {
    this.appOrigin = new URL(config.getOrThrow<string>('APP_URL')).origin
  }

  afterInit(server: RealtimeServer): void {
    this.server = server
    server.engine.use(onHandshakeOnly(createSessionMiddleware(this.config, this.redis)))
    server.use((socket, next) => {
      this.authenticate(socket).then(() => next(), (error: Error) => next(error))
    })
    this.realtime.attach(server)
    this.recheckTimer = setInterval(() => void this.recheck(), RECHECK_MS)
    this.recheckTimer.unref()
  }

  async handleConnection(socket: RealtimeSocket): Promise<void> {
    const { userId, sessionId } = socket.data
    await socket.join([userRoom(userId), sessionRoom(sessionId)])
    this.logger.log(`socket connected: user ${userId}`)
    await this.realtime.socketOpened(userId, socket.id)
    if (socket.disconnected) await this.realtime.socketClosed(userId, socket.id)
    await this.keepNewest(userId)
  }

  handleDisconnect(socket: RealtimeSocket): void {
    const { userId } = socket.data
    if (!userId) return
    this.logger.log(`socket disconnected: user ${userId}`)
    void this.realtime.socketClosed(userId, socket.id)
  }

  onModuleDestroy(): void {
    clearInterval(this.recheckTimer)
  }

  private async authenticate(socket: RealtimeSocket): Promise<void> {
    if (!isAllowedOrigin(socket.handshake.headers.origin, this.appOrigin)) throw refuse('ORIGIN_NOT_ALLOWED')
    const req = socket.request as Request
    const session = req.session
    if (session?.revoked) throw refuse('SESSION_REVOKED')
    if (!session?.userId) throw refuse(hasSessionCookie(req) ? 'SESSION_EXPIRED' : 'UNAUTHENTICATED')
    if (!session.absoluteExpiresAt || Date.now() >= session.absoluteExpiresAt) throw refuse('SESSION_EXPIRED')
    const profile = await this.users.getAccessProfile(session.userId)
    if (!profile || profile.deleted || profile.status === 'suspended') throw refuse('SESSION_REVOKED')
    socket.data = { userId: session.userId, sessionId: req.sessionID }
  }

  private async keepNewest(userId: string): Promise<void> {
    if (!this.server) return
    const sockets = await this.server.in(userRoom(userId)).fetchSockets()
    if (sockets.length <= MAX_SOCKETS_PER_USER) return
    sockets
      // A competing tab must not evict a healthy exam owner through the generic socket cap.
      .filter((socket) => !socket.data.examAttemptId)
      .sort((a, b) => a.handshake.issued - b.handshake.issued)
      .slice(0, sockets.length - MAX_SOCKETS_PER_USER)
      .forEach((socket) => socket.disconnect(true))
  }

  private async recheck(): Promise<void> {
    if (!this.server) return
    const sockets = [...this.server.of('/').sockets.values()] as RealtimeSocket[]
    const profiles = new Map<string, boolean>()
    for (const socket of sockets) {
      const { userId, sessionId } = socket.data
      if (!userId) continue
      try {
        const raw = await this.redis.get(SESSION_KEY_PREFIX + sessionId)
        const session = raw ? (JSON.parse(raw) as { userId?: string; absoluteExpiresAt?: number }) : null
        let active = profiles.get(userId)
        if (active === undefined) {
          const profile = await this.users.getAccessProfile(userId)
          active = !!profile && !profile.deleted && profile.status !== 'suspended'
          profiles.set(userId, active)
        }
        const valid = session?.userId === userId && !!session.absoluteExpiresAt && Date.now() < session.absoluteExpiresAt
        if (!valid || !active) socket.disconnect(true)
      } catch (error) {
        this.logger.warn(`Socket re-check failed for user ${userId}: ${error instanceof Error ? error.message : error}`)
      }
    }
  }
}
