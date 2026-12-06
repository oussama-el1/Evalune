// Owner: Member 3
// US-40: deletes export files 24 hours after they are ready (decision G6). Ours, not the files module's: the
// expiry is on `export_jobs` (our table) and `FilesService.delete(ownerId, fileId)` already does the deletion
// (row first, then the bytes, F6). `export_jobs.file_id` is `SetNull`, so the job row stays as history.
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service'
import { FilesService } from '../files/files.service'

export const EXPORT_CLEANUP_INTERVAL_MS = 15 * 60 * 1000
/** At most this many files per run, so one run never holds the API long. The next run takes the rest. */
const BATCH = 100

@Injectable()
export class ExportCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ExportCleanupService.name)
  private timer?: ReturnType<typeof setInterval>
  private running = false

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.runSafely(), EXPORT_CLEANUP_INTERVAL_MS)
    this.timer.unref()
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer)
  }

  /** Deletes the files of expired exports. Returns how many were deleted. Exposed for tests. */
  async deleteExpired(now = new Date()): Promise<number> {
    const jobs = await this.prisma.exportJob.findMany({
      where: { fileId: { not: null }, expiresAt: { lte: now } },
      orderBy: { expiresAt: 'asc' },
      take: BATCH,
      select: { id: true, requestedById: true, fileId: true },
    })
    let deleted = 0
    for (const job of jobs) {
      try {
        await this.files.delete(job.requestedById, job.fileId!)
        deleted++
      } catch (error) {
        // Already gone (404): unlink it so it is not tried again. Anything else: try at the next run.
        if ((error as { getStatus?: () => number })?.getStatus?.() === 404) {
          await this.prisma.exportJob.update({ where: { id: job.id }, data: { fileId: null } })
        } else {
          this.logger.warn(`Could not delete the file of export ${job.id}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    return deleted
  }

  private async runSafely(): Promise<void> {
    if (this.running) return
    this.running = true
    try {
      const deleted = await this.deleteExpired()
      if (deleted > 0) this.logger.log(`Deleted ${deleted} expired export file(s).`)
    } catch (error) {
      this.logger.error(`Export cleanup failed: ${error instanceof Error ? error.message : String(error)}`)
    } finally {
      this.running = false
    }
  }
}
