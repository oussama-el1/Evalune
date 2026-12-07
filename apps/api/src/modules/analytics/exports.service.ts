// Owner: Member 3
// US-40: export jobs (decisions G6, G13). The teacher asks for a PDF or CSV; a worker on the shared Redis queue
// builds it and saves it as a `File` with purpose `export`; the page polls the job until it is ready.
import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common'
import type { AvailableExportFormat, CreateExportRequest, ExamAnalyticsFilters, ExportJobResponse } from '@evalune/contracts'
import type { ExportJob } from '../../generated/prisma/client'
import { PrismaService } from '../../prisma/prisma.service'
import { AuditService } from '../access-control/audit.service'
import { AiJobQueue, type QueueOptions } from '../ai-client/ai-job-queue'
import type { ExamAccessInfo } from '../exams/exams.service'
import { FilesService } from '../files/files.service'
import { notFound } from '../grading/grading-data'
import { UsersService } from '../users/users.service'
import { AnalyticsService, cleanFilters } from './analytics.service'
import { renderGradeSheetCsv } from './export-csv'
import { EXPORT_FILE_STORE, type ExportFileStore } from './export-file-store'
import { renderAnalyticsReport } from './export-pdf'

/** The Redis queue name. The queue itself is `AiJobQueue` (ai-client): generic, ids only, retries, recovery. */
export const EXPORT_QUEUE = 'export'
/** An export file is deleted this long after it is ready (G6). */
export const EXPORT_TTL_MS = 24 * 60 * 60 * 1000
export const EXPORT_QUEUE_OPTIONS: QueueOptions = { timeoutMs: 60_000, maxAttempts: 2, backoffMs: [5_000] }

const MIME: Record<AvailableExportFormat, string> = {
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
}
const GENERIC_FAILURE = 'The export could not be prepared. Your data is unchanged; try again.'
const ACTIVE = ['queued', 'processing'] as const

@Injectable()
export class ExportsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ExportsService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
    private readonly files: FilesService,
    private readonly queue: AiJobQueue,
    @Inject(EXPORT_FILE_STORE) private readonly store: ExportFileStore,
    private readonly users: UsersService,
  ) {}

  /** Starts the worker, then queues every job left queued or processing (the database is the source of truth). */
  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.queue.process(EXPORT_QUEUE, {
        run: (jobId) => this.run(jobId),
        onGiveUp: (jobId, error) => this.markFailed(jobId, error),
      }, EXPORT_QUEUE_OPTIONS)
      const waiting = await this.prisma.exportJob.findMany({ where: { status: { in: [...ACTIVE] } }, select: { id: true } })
      for (const job of waiting) await this.enqueue(job.id)
    } catch (error) {
      this.logger.error(`The export worker did not start: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /**
   * POST /exams/{examId}/exports. The same export (exam, format, filters) already waiting for this teacher is
   * returned instead of a second job, so a double click makes one file.
   */
  async create(exam: ExamAccessInfo, userId: string, request: CreateExportRequest): Promise<ExportJobResponse> {
    const { title } = await this.analytics.loadExam(exam.id) // 409 before the exam is closed
    const filters = cleanFilters(request.filters ?? {})
    const waiting = await this.prisma.exportJob.findMany({
      where: { examId: exam.id, requestedById: userId, format: request.format, status: { in: [...ACTIVE] } },
      orderBy: { createdAt: 'desc' },
    })
    const same = waiting.find((job) => sameFilters(parseFilters(job.filters), filters))
    if (same) {
      await this.enqueue(same.id)
      return this.toResponse(same, userId)
    }

    const job = await this.prisma.$transaction(async (tx) => {
      const created = await tx.exportJob.create({
        data: { examId: exam.id, requestedById: userId, format: request.format, filters: { ...filters } },
      })
      const [actor] = await this.users.getSummaries([userId], tx)
      await this.audit.record(tx, {
        action: 'analytics.export_requested',
        actorId: userId,
        targetType: 'exam',
        targetId: exam.id,
        organizationId: exam.organizationId,
        details: { exportId: created.id, format: request.format, filters: { ...filters }, actorName: actor?.name, targetName: title },
      })
      return created
    })
    await this.enqueue(job.id)
    return this.toResponse(job, userId)
  }

  /** GET /exports/{exportId}: only the teacher who asked; anyone else gets 404 (never 403). */
  async get(exportId: string, userId: string): Promise<ExportJobResponse> {
    const job = await this.prisma.exportJob.findUnique({ where: { id: exportId } })
    if (!job || job.requestedById !== userId) throw notFound('Export not found.')
    // A job Redis lost is queued again; enqueue() skips ids already waiting.
    if (job.status === 'queued') await this.enqueue(job.id)
    return this.toResponse(job, userId)
  }

  /** The worker: builds the file, saves it through the files module, marks the job ready. Throw = retry. */
  async run(jobId: string): Promise<void> {
    const job = await this.prisma.exportJob.findUnique({ where: { id: jobId } })
    if (!job || !(ACTIVE as readonly string[]).includes(job.status)) return
    if (job.format !== 'pdf' && job.format !== 'csv') {
      throw Object.assign(new Error(`Format ${job.format} is not available.`), { retryable: false })
    }
    await this.prisma.exportJob.updateMany({ where: { id: jobId, status: { in: [...ACTIVE] } }, data: { status: 'processing' } })

    const data = await this.analytics.exportData(job.examId, parseFilters(job.filters))
    const bytes = job.format === 'csv' ? renderGradeSheetCsv(data) : await renderAnalyticsReport(data, await this.analytics.reportContext(job.examId))
    const name = exportFileName(data.analytics.exam.title, job.format)

    await this.prisma.$transaction(async (tx) => {
      const file = await this.store.createGenerated(tx, job.requestedById, 'export', name, MIME[job.format as AvailableExportFormat], bytes)
      await tx.exportJob.update({
        where: { id: jobId },
        data: { status: 'ready', fileId: file.id, errorMessage: null, expiresAt: new Date(Date.now() + EXPORT_TTL_MS) },
      })
    })
  }

  /** The job will not be tried again: `failed`, with a message the teacher can read. Never throws. */
  async markFailed(jobId: string, error: unknown): Promise<void> {
    this.logger.warn(`Export ${jobId} failed: ${error instanceof Error ? error.message : String(error)}`)
    try {
      await this.prisma.exportJob.updateMany({
        where: { id: jobId, status: { in: [...ACTIVE] } },
        data: { status: 'failed', errorMessage: GENERIC_FAILURE },
      })
    } catch (saveError) {
      this.logger.error(`Could not mark export ${jobId} failed: ${String(saveError)}`)
    }
  }

  private async toResponse(job: ExportJob, userId: string, now = Date.now()): Promise<ExportJobResponse> {
    const expired = job.status === 'ready' && (job.expiresAt === null || job.expiresAt.getTime() <= now || job.fileId === null)
    let file: { url: string; sizeBytes: number; originalName: string } | null = null
    if (job.status === 'ready' && !expired && job.fileId) {
      // F5: we checked who may see it (the requester, above); the files module hands out the signed link.
      file = await this.files.getInfo(userId, job.fileId).catch(() => null)
    }
    return {
      id: job.id,
      examId: job.examId,
      format: job.format,
      status: job.status,
      filters: parseFilters(job.filters),
      downloadUrl: file?.url ?? null,
      fileName: file?.originalName ?? null,
      sizeBytes: file?.sizeBytes ?? null,
      errorMessage: job.status === 'failed' ? job.errorMessage ?? GENERIC_FAILURE : null,
      expiresAt: job.expiresAt?.toISOString() ?? null,
      expired: expired || (job.status === 'ready' && file === null),
      createdAt: job.createdAt.toISOString(),
    }
  }

  /** Never throws: a job Redis did not take is queued again at the next start or the next poll. */
  private async enqueue(jobId: string): Promise<void> {
    try {
      await this.queue.enqueue(EXPORT_QUEUE, jobId)
    } catch (error) {
      this.logger.warn(`Could not queue export ${jobId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

/** Reads the stored filters back, keeping only known keys with the right type. */
export function parseFilters(value: unknown): ExamAnalyticsFilters {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const raw = value as Record<string, unknown>
  const text = (key: string) => (typeof raw[key] === 'string' && raw[key] ? (raw[key] as string) : undefined)
  const attempts = text('attempts')
  return cleanFilters({
    group: text('group'),
    from: text('from'),
    to: text('to'),
    attempts: attempts === 'all' || attempts === 'exclude_flagged' || attempts === 'include_cancelled' ? attempts : undefined,
  })
}

function sameFilters(a: ExamAnalyticsFilters, b: ExamAnalyticsFilters): boolean {
  return (a.group ?? '') === (b.group ?? '') && (a.from ?? '') === (b.from ?? '') && (a.to ?? '') === (b.to ?? '')
    && (a.attempts ?? 'all') === (b.attempts ?? 'all')
}

/** An ASCII-only name, so download headers never need escaping: "results-biology-midterm.csv". */
export function exportFileName(title: string, format: AvailableExportFormat): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${format === 'pdf' ? 'statistics' : 'results'}-${slug || 'exam'}.${format}`
}
