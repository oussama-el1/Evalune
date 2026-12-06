import { randomUUID } from 'node:crypto'
import { HttpStatus, Inject, Logger, type OnModuleDestroy } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import { ATTEMPT_SUBMITTED, TEACHER_INTERVENTION, type AttemptSubmitted, type TeacherInterventionEvent } from '../../common/events'
import { SubscribeMessage, WebSocketGateway, type OnGatewayDisconnect } from '@nestjs/websockets'
import type { ExamConnectionAck } from '@evalune/contracts'
import type { RealtimeSocket } from '../notifications/realtime.service'
import { REDIS_CLIENT, type RedisClient } from '../../redis/redis.constants'
import { SESSION_KEY_PREFIX } from '../auth/session/session.config'
import { UsersService } from '../users/users.service'
import { Public } from '../access-control/decorators/public.decorator'
import { AppError } from '../../common/errors/app-error'
import type { ExamConnectionProof } from './attempt-connection-proof'
import { AttemptConnectionStateService } from './attempt-connection-state.service'

type Owner = { studentId: string; socket: RealtimeSocket; lastHeartbeat: number; resumeToken: string; transportRetired: boolean }
export type { ExamConnectionProof } from './attempt-connection-proof'
export const EXAM_CONNECTION_GRACE_MS = 30_000

/** Shares the root gateway's authenticated namespace, middleware and session revocation. */
@WebSocketGateway({ serveClient: false, maxHttpBufferSize: 16 * 1024 })
export class AttemptConnectionsGateway implements OnGatewayDisconnect, OnModuleDestroy {
  private destroyed = false
  private sweeping = false
  private readonly logger = new Logger(AttemptConnectionsGateway.name)
  private readonly owners = new Map<string, Owner>()
  private readonly pending = new WeakSet<RealtimeSocket>()
  private readonly queues = new Map<string, Promise<unknown>>()
  private readonly refused = new WeakMap<RealtimeSocket, Set<string>>()
  private readonly timer = setInterval(() => void this.sweep(), 5000)

  constructor(
    private readonly state: AttemptConnectionStateService,
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    private readonly users: UsersService,
  ) { this.timer.unref() }

  // The HTTP-only global guard cannot authorize ws. Each message explicitly
  // revalidates the session and role below, before accessing any Attempt.
  @Public()
  @SubscribeMessage('exam:join')
  join(socket: RealtimeSocket, message: unknown): Promise<ExamConnectionAck> {
    return this.message(socket, message, true)
  }

  @Public()
  @SubscribeMessage('heartbeat')
  heartbeat(socket: RealtimeSocket, message: unknown): Promise<ExamConnectionAck> {
    return this.message(socket, message, false)
  }

  handleDisconnect(socket: RealtimeSocket) {
    const id = socket.data?.examAttemptId
    const owner = id ? this.owners.get(id) : undefined
    if (!owner || owner.socket !== socket || owner.transportRetired) return
    // Retire HTTP access immediately for this exact transport. Keep the record
    // through grace so a short interruption need not change Attempt status.
    owner.transportRetired = true
    delete socket.data.examAttemptId
    this.logger.log(`Exam connection retired: attempt=${id} socket=${socket.id}`)
  }

  onModuleDestroy() {
    this.destroyed = true
    clearInterval(this.timer)
    for (const owner of this.owners.values()) delete owner.socket.data.examAttemptId
    this.owners.clear()
  }

  /** Called only after HTTP authentication and under the Attempt transaction locks. */
  assertOwnership(attemptId: string, studentId: string, proof?: ExamConnectionProof) {
    const owner = this.owners.get(attemptId.toLowerCase())
    let reason: string | undefined
    if (!proof?.token) reason = 'missing-credential'
    else if (!owner) reason = 'no-lease'
    else if (owner.studentId !== studentId || owner.socket.data.sessionId !== proof.sessionId) reason = 'scope-mismatch'
    else if (owner.resumeToken !== proof.token) reason = 'superseded-credential'
    else if (!this.isTransportLive(owner)) reason = 'retired-transport'
    else if (Date.now() - owner.lastHeartbeat >= EXAM_CONNECTION_GRACE_MS) reason = 'expired-lease'
    if (reason) {
      this.logger.debug(`Exam HTTP ownership denied: attempt=${attemptId} reason=${reason}`)
      throw new AppError(HttpStatus.FORBIDDEN, 'EXAM_CONNECTION_REQUIRED', 'Reconnect to your exam to continue.')
    }
  }

  hasLiveOwner(attemptId: string, studentId: string) {
    const owner = this.owners.get(attemptId.toLowerCase())
    return Boolean(owner && owner.studentId === studentId && this.isTransportLive(owner)
      && Date.now() - owner.lastHeartbeat < EXAM_CONNECTION_GRACE_MS)
  }

  @OnEvent(TEACHER_INTERVENTION)
  async intervention({ attemptIds }: TeacherInterventionEvent) {
    await Promise.all(attemptIds.map(id => this.signalOwner(id)))
  }

  @OnEvent(ATTEMPT_SUBMITTED)
  async submitted({ attemptId }: AttemptSubmitted) {
    await this.signalOwner(attemptId)
  }

  private async signalOwner(attemptId: string) {
    const id = attemptId.toLowerCase()
    const owner = this.owners.get(id)
    if (!owner || !this.hasLiveOwner(id, owner.studentId) || !await this.authenticated(owner.socket)) return
    if (this.owners.get(id) === owner && this.hasLiveOwner(id, owner.studentId)) {
      owner.socket.emit('exam:intervention', { attemptId: id })
    }
  }

  private isTransportLive(owner: Owner) {
    return !owner.transportRetired && owner.socket.connected
  }

  private reportCompetition(id: string, socket: RealtimeSocket) {
    const refused = this.refused.get(socket) ?? new Set<string>()
    if (refused.has(id) || refused.size >= 16) return
    refused.add(id)
    this.refused.set(socket, refused)
    this.logger.log(`Exam connection rejected: attempt=${id} socket=${socket.id} code=SECOND_SESSION`)
    void this.state.observe(id, socket.data.userId, 'SECOND_SESSION').catch(() => {
      this.logger.error(`Could not record SECOND_SESSION for Attempt ${id}`)
    })
  }

  private serialize<T>(id: string, work: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(id) ?? Promise.resolve()
    const result = previous.catch(() => undefined).then(work)
    this.queues.set(id, result)
    void result.finally(() => { if (this.queues.get(id) === result) this.queues.delete(id) }).catch(() => undefined)
    return result
  }

  private async authenticated(socket: RealtimeSocket) {
    const { userId, sessionId } = socket.data ?? {}
    if (!userId || !sessionId) return false
    const raw = await this.redis.get(SESSION_KEY_PREFIX + sessionId)
    const session = raw ? JSON.parse(raw) : null
    if (session?.userId !== userId || session.revoked || !(session.absoluteExpiresAt > Date.now())) return false
    const profile = await this.users.getAccessProfile(userId)
    return profile?.role === 'student' && profile.status === 'active' && !profile.deleted
  }

  private async message(socket: RealtimeSocket, message: unknown, join: boolean): Promise<ExamConnectionAck> {
    if (!message || typeof message !== 'object' || !('attemptId' in message)
      || typeof message.attemptId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(message.attemptId)) {
      return { ok: false, code: 'INVALID_MESSAGE' }
    }
    const requestedId = message.attemptId
    const id = requestedId.toLowerCase()
    const resumeToken = 'resumeToken' in message && typeof message.resumeToken === 'string' ? message.resumeToken : undefined
    if (this.destroyed || this.pending.has(socket)) return { ok: false, code: 'CONFLICT' }
    this.pending.add(socket)
    try {
      if (!(await this.authenticated(socket))) return { ok: false, code: 'UNAUTHENTICATED' }
      return await this.serialize(id, async () => {
        if (this.destroyed || socket.disconnected) return { ok: false, code: 'CONFLICT' } as const
        for (const [otherId, other] of this.owners) {
          if (otherId !== id && other.socket === socket) return { ok: false, code: 'CONFLICT' } as const
        }
        const owner = this.owners.get(id)
        if (!join && (!owner || owner.socket !== socket || !this.isTransportLive(owner))) return { ok: false, code: 'CONFLICT' } as const
        if (owner && owner.studentId !== socket.data.userId) return { ok: false, code: 'FORBIDDEN' } as const
        const resuming = join && owner && resumeToken === owner.resumeToken
          && owner.socket.data.sessionId === socket.data.sessionId
        const expired = owner && Date.now() - owner.lastHeartbeat >= EXAM_CONNECTION_GRACE_MS
        if (owner && owner.socket !== socket && !resuming && this.isTransportLive(owner) && !expired) {
          // The active lease already establishes the Attempt's student identity.
          // Persistence and delivery cannot change this ownership decision.
          this.reportCompetition(id, socket)
          return { ok: false, code: 'SECOND_SESSION' } as const
        }
        if (!join && expired) return { ok: false, code: 'CONFLICT' } as const
        if (owner && expired) {
          await this.state.observe(id, owner.studentId, 'DISCONNECTED')
        }
        const observed = await this.state.observe(id, socket.data.userId, 'join')
        if (this.destroyed || socket.disconnected) return { ok: false, code: 'CONFLICT' } as const
        if (join && ['invited', 'ready'].includes(observed.status)) {
          return { ok: false, code: 'FORBIDDEN' } as const
        }
        if (owner && owner.socket !== socket) delete owner.socket.data.examAttemptId
        socket.data.examAttemptId = id
        const sameLease = owner?.socket === socket && this.isTransportLive(owner) && !expired
        const nextToken = sameLease ? owner.resumeToken : randomUUID()
        this.owners.set(id, { socket, studentId: socket.data.userId, lastHeartbeat: Date.now(), resumeToken: nextToken, transportRetired: false })
        if (!sameLease) {
          this.logger.log(`Exam connection acquired: attempt=${id} socket=${socket.id}`)
          if (owner && owner.socket !== socket && this.isTransportLive(owner)) {
            this.logger.log(`Exam connection superseded: attempt=${id} socket=${owner.socket.id}`)
            owner.socket.disconnect(true)
          }
        }
        return { ok: true, attemptId: requestedId, ...observed, resumeToken: nextToken } as const
      })
    } catch (error) {
      if (error instanceof AppError && error.getStatus() < 500) {
        return { ok: false, code: 'FORBIDDEN' }
      }
      this.logger.warn(`Could not verify connection for Attempt ${id}`)
      return { ok: false, code: 'UNAVAILABLE' }
    } finally { this.pending.delete(socket) }
  }

  private async sweep() {
    if (this.destroyed || this.sweeping) return
    this.sweeping = true
    try {
      for (const [id, captured] of this.owners) {
        if (Date.now() - captured.lastHeartbeat < EXAM_CONNECTION_GRACE_MS) continue
        await this.serialize(id, async () => {
          if (this.owners.get(id) !== captured || Date.now() - captured.lastHeartbeat < EXAM_CONNECTION_GRACE_MS) return
          this.logger.log(`Exam connection expired: attempt=${id} socket=${captured.socket.id}`)
          try {
            await this.state.observe(id, captured.studentId, 'DISCONNECTED')
            delete captured.socket.data.examAttemptId
            this.owners.delete(id)
          } catch (error) {
            // Drop unavailable retired scopes; a subsequent join rechecks DB state.
            delete captured.socket.data.examAttemptId
            this.owners.delete(id)
            this.logger.warn(error instanceof Error ? error.message : 'Connection supervision failed')
          }
        })
      }
    } finally { this.sweeping = false }
  }
}
