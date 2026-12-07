// Owner: Member 3
// Live updates of the analytics dashboards (bonus module "Advanced analytics dashboard": real-time data updates).
// The stream only says "the numbers of exam X may have changed"; the page refetches them through the normal,
// guarded routes. So the stream itself never carries scores or names.
import { Injectable, Logger, type MessageEvent, type OnModuleDestroy } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'
import type { AnalyticsChangeReason, AnalyticsLiveEvent } from '@evalune/contracts'
import { Observable, Subject, concat, concatMap, filter, from, interval, map, merge, mergeMap, of, takeUntil, takeWhile } from 'rxjs'
import { ATTEMPT_SUBMITTED, INTEGRITY_ALERT, type AttemptSubmitted, type IntegrityAlert } from '../../common/events'
import { LIVE_SESSION_ENDED } from '../exam-sessions/teacher-live-session.service'
import { ExamsService } from '../exams/exams.service'
import { SCORES_CHANGED, type ScoresChanged } from '../grading/grading-events'
import { EXAM_CLOSED_EVENT } from '../grading/grading.listener'

/**
 * The first change of an exam is sent at once; further changes within this window are sent as one follow-up
 * at its end (a class submitting at the bell gives 2 messages, not 30).
 */
export const LIVE_COALESCE_MS = 300
/** A comment line this often keeps proxies from closing a quiet stream. */
export const LIVE_HEARTBEAT_MS = 25_000
/** Exam owners remembered for filtering (an exam never changes owner). */
const OWNER_CACHE_MAX = 5000

export type LiveAudience = { role: 'teacher'; userId: string } | { role: 'admin' }

@Injectable()
export class AnalyticsLiveService implements OnModuleDestroy {
  private readonly logger = new Logger(AnalyticsLiveService.name)
  private readonly changes = new Subject<AnalyticsLiveEvent>()
  /** Exams sent less than LIVE_COALESCE_MS ago, with the reason of a change still to send (null: none). */
  private readonly windows = new Map<string, { pending: AnalyticsChangeReason | null; timer: NodeJS.Timeout }>()
  private readonly owners = new Map<string, string>()
  /** Ends every open stream on shutdown, so the HTTP server can close. */
  private readonly destroyed = new Subject<void>()

  constructor(private readonly exams: ExamsService) {}

  onModuleDestroy(): void {
    for (const { timer } of this.windows.values()) clearTimeout(timer)
    this.windows.clear()
    this.destroyed.next()
    this.destroyed.complete()
    this.changes.complete()
  }

  @OnEvent(ATTEMPT_SUBMITTED)
  onAttemptSubmitted(event: AttemptSubmitted): void {
    this.changed(event.examId, 'attempt_submitted')
  }

  @OnEvent(SCORES_CHANGED)
  onScoresChanged(event: ScoresChanged): void {
    this.changed(event.examId, 'scores_changed')
  }

  @OnEvent(INTEGRITY_ALERT)
  onIntegrityAlert(event: IntegrityAlert): void {
    this.changed(event.examId, 'integrity_alert')
  }

  @OnEvent(EXAM_CLOSED_EVENT)
  @OnEvent(LIVE_SESSION_ENDED)
  onExamClosed(event: { examId: string }): void {
    this.changed(event.examId, 'exam_closed')
  }

  /**
   * Records a change: sent at once, unless this exam was sent less than LIVE_COALESCE_MS ago; then one
   * follow-up goes out at the end of that window, with the latest reason (scores changing after a submit).
   */
  changed(examId: string, reason: AnalyticsChangeReason): void {
    const window = this.windows.get(examId)
    if (window) {
      window.pending = reason
      return
    }
    this.changes.next({ examId, reason, at: new Date().toISOString() })
    const timer = setTimeout(() => {
      const ended = this.windows.get(examId)
      this.windows.delete(examId)
      if (ended?.pending) this.changed(examId, ended.pending)
    }, LIVE_COALESCE_MS)
    timer.unref?.()
    this.windows.set(examId, { pending: null, timer })
  }

  /**
   * The SSE stream of one viewer: a `ready` event, then `changed` events (a teacher: their own exams only; an
   * admin: all), and a `ping` every LIVE_HEARTBEAT_MS. It ends at the first message after `stillSignedIn` says no
   * (signed out, revoked or expired session).
   */
  stream(audience: LiveAudience, stillSignedIn: () => Promise<boolean> = async () => true): Observable<MessageEvent> {
    const changes = this.changes.pipe(
      mergeMap((event) => (audience.role === 'admin' ? of(event) : from(this.isOwner(event.examId, audience.userId)).pipe(
        filter(Boolean),
        map(() => event),
      ))),
      map((event): MessageEvent => ({ type: 'changed', data: event })),
    )
    const heartbeat = interval(LIVE_HEARTBEAT_MS).pipe(map((): MessageEvent => ({ type: 'ping', data: '' })))
    const checked = merge(changes, heartbeat).pipe(
      concatMap(async (message) => ({ message, allowed: await stillSignedIn().catch(() => false) })),
      takeWhile(({ allowed }) => allowed),
      map(({ message }) => message),
    )
    return concat(of<MessageEvent>({ type: 'ready', data: { at: new Date().toISOString() } }), checked).pipe(takeUntil(this.destroyed))
  }

  private async isOwner(examId: string, userId: string): Promise<boolean> {
    let owner = this.owners.get(examId)
    if (owner === undefined) {
      try {
        owner = (await this.exams.getAccessInfo(examId))?.ownerId ?? ''
      } catch (error) {
        this.logger.warn(`Live update: could not read the owner of exam ${examId}: ${error instanceof Error ? error.message : error}`)
        return false
      }
      if (this.owners.size >= OWNER_CACHE_MAX) this.owners.delete(this.owners.keys().next().value as string)
      this.owners.set(examId, owner)
    }
    return owner === userId
  }
}
