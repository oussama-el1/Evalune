import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import type { Prisma } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { ExamsService } from './exams.service'
import { EventEmitter2 } from '@nestjs/event-emitter'
import { EXAM_CLOSED, type ExamClosed } from '../../common/events'

const SCAN_INTERVAL_MS = 5_000
const runningAttempt = { startedAt: { not: null }, submittedAt: null }

/** L1: the server opens published Exams when their start time arrives. */
@Injectable()
export class ExamLifecycleService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExamLifecycleService.name)
  private timer?: ReturnType<typeof setInterval>
  private scanning = false

  @Inject(ExamsService)
  private readonly exams!: ExamsService

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly events: EventEmitter2) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.scan(), SCAN_INTERVAL_MS)
    this.timer.unref()
    void this.scan()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  /** Caller holds the parent Exam row lock. This is also used by start when the job is late. */
  async openDue(tx: Prisma.TransactionClient, examId: string, now: Date): Promise<boolean> {
    const [opened] = await tx.exam.updateManyAndReturn({
      where: { id: examId, status: 'published', archivedAt: null, windowStartsAt: { lte: now } },
      data: { status: 'open', openedAt: now },
      select: { id: true, organizationId: true, title: true },
    })
    if (!opened) return false
    await this.audit.record(tx, {
      action: 'exam.opened', targetType: 'exam', targetId: examId,
      organizationId: opened.organizationId, details: { targetName: opened.title },
    })
    return true
  }

  async reconcileOne(examId: string): Promise<void> {
    const closed = await this.prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM exams WHERE id = ${examId}::uuid FOR UPDATE
      `
      if (!row) return
      const [{ now }] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
      await this.openDue(tx, examId, now)
      const ended = await tx.exam.findFirst({
        where: { id: examId, status: 'open', archivedAt: null, windowEndsAt: { lte: now },
          attempts: { none: runningAttempt } },
        select: { id: true },
      })
      if (!ended) return false
      await this.exams.closeSession(tx, examId, now, null)
      return true
    })
    if (closed) {
      try { this.events.emit(EXAM_CLOSED, { examId } satisfies ExamClosed) }
      catch (error) { this.logger.error(`Could not dispatch closure for Exam ${examId}.`, error) }
    }
  }

  private async scan(): Promise<void> {
    if (this.scanning) return
    this.scanning = true
    try {
      // Repeated bounded batches drain a backlog; the conditional transition is safe across API instances.
      for (;;) {
        const [{ now }] = await this.prisma.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`
        const rows = await this.prisma.exam.findMany({
          where: { archivedAt: null, OR: [
            { status: 'published', windowStartsAt: { lte: now } },
            { status: 'open', windowEndsAt: { lte: now }, attempts: { none: runningAttempt } },
          ] },
          orderBy: [{ windowStartsAt: 'asc' }, { id: 'asc' }], take: 100,
          select: { id: true },
        })
        if (rows.length === 0) break
        let failures = 0
        for (const row of rows) {
          try { await this.reconcileOne(row.id) }
          catch (error) { failures++; this.logger.error(`Could not reconcile exam ${row.id}.`, error) }
        }
        if (rows.length < 100 || failures > 0) break
      }
    } catch (error) {
      this.logger.error('Scheduled Exam lifecycle scan failed.', error)
    } finally {
      this.scanning = false
    }
  }
}
