import { Inject, Logger, type OnModuleDestroy } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { SubscribeMessage, WebSocketGateway, type OnGatewayDisconnect } from '@nestjs/websockets'
import { isUUID } from 'class-validator'
import { ATTEMPT_SUBMITTED, INTEGRITY_ALERT, TEACHER_INTERVENTION } from '../../common/events'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'
import { Public } from '../access-control/decorators/public.decorator'
import { SESSION_KEY_PREFIX } from '../auth/session/session.config'
import type { RealtimeSocket } from '../notifications/realtime.service'
import { UsersService } from '../users/users.service'
import { LIVE_SESSION_ENDED, TeacherLiveSessionService } from './teacher-live-session.service'

@WebSocketGateway({ serveClient: false, maxHttpBufferSize: 16 * 1024 })
export class TeacherMonitorGateway implements OnGatewayDisconnect, OnModuleDestroy {
  private readonly logger = new Logger(TeacherMonitorGateway.name)
  private readonly subscribers = new Map<RealtimeSocket, string>()
  private readonly pending = new WeakSet<RealtimeSocket>()
  private readonly updates = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(
    private readonly live: TeacherLiveSessionService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly users: UsersService,
  ) {}

  @Public()
  @SubscribeMessage('monitor:subscribe')
  async subscribe(socket: RealtimeSocket, message: unknown): Promise<{ ok: boolean }> {
    if (this.pending.has(socket)) return { ok: false }
    this.subscribers.delete(socket)
    if (!message || typeof message !== 'object' || !('examId' in message)
      || typeof message.examId !== 'string' || !isUUID(message.examId)) return { ok: false }
    this.pending.add(socket)
    try {
      const examId = message.examId.toLowerCase()
      if (!await this.authorized(socket, examId) || !socket.connected) return { ok: false }
      this.subscribers.set(socket, examId)
      return { ok: true }
    } catch {
      return { ok: false }
    } finally {
      this.pending.delete(socket)
    }
  }

  handleDisconnect(socket: RealtimeSocket) {
    this.subscribers.delete(socket)
  }

  onModuleDestroy() {
    for (const timer of this.updates.values()) clearTimeout(timer)
    this.updates.clear()
    this.subscribers.clear()
  }

  @OnEvent(INTEGRITY_ALERT)
  @OnEvent(ATTEMPT_SUBMITTED)
  @OnEvent(LIVE_SESSION_ENDED)
  @OnEvent(TEACHER_INTERVENTION)
  update({ examId }: { examId: string }) {
    if (this.updates.has(examId) || ![...this.subscribers.values()].includes(examId)) return
    // One refresh signal per burst, with the persisted snapshot as the source of truth.
    this.updates.set(examId, setTimeout(() => {
      this.updates.delete(examId)
      void this.broadcast(examId)
    }, 150))
  }

  private async broadcast(examId: string) {
    for (const [socket, subscribedExam] of this.subscribers) {
      if (examId !== subscribedExam) continue
      try {
        const allowed = await this.authorized(socket, examId)
        if (this.subscribers.get(socket) !== examId) continue
        if (allowed && socket.connected) socket.emit('monitor:update', { examId })
        else this.subscribers.delete(socket)
      } catch {
        this.logger.warn('Could not authorize a monitor update')
      }
    }
  }

  private async authorized(socket: RealtimeSocket, examId: string) {
    const { userId, sessionId } = socket.data ?? {}
    if (!userId || !sessionId || !socket.connected) return false
    const raw = await this.redis.get(SESSION_KEY_PREFIX + sessionId)
    const session = raw ? JSON.parse(raw) : null
    if (session?.userId !== userId || session.revoked || !(session.absoluteExpiresAt > Date.now())) return false
    const profile = await this.users.getAccessProfile(userId)
    return profile?.role === 'teacher' && profile.status === 'active' && !profile.deleted &&
      this.live.canSubscribe(examId, userId)
  }
}
