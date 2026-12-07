// Owner: Member 3
// US-40: statistics and exports (authorization-matrix: exam statistics and exports = exam owner only).
import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import type { AnalyticsExamSummary, AnalyticsPlatformStatistics, ExamAnalyticsResponse, ExportJobResponse } from '@evalune/contracts'
import type { Request, Response } from 'express'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import type { AuthContext } from '../access-control/auth-context'
import { CurrentAuth, CurrentUser } from '../auth/session/current-user.decorator'
import { SessionService } from '../auth/session/session.service'
import type { SessionUser } from '../auth/session/session.types'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { invalid } from '../grading/grading-data'
import { AnalyticsLiveService } from './analytics-live.service'
import { AnalyticsService } from './analytics.service'
import { AnalyticsIndexQueryDto, ExamAnalyticsFiltersDto, PlatformStatisticsFiltersDto } from './dto/analytics-filters.dto'
import { CreateExportDto } from './dto/create-export.dto'
import { ExportsService } from './exports.service'

const IDEMPOTENCY_KEY_MAX = 128

/** GET /analytics/exams: the teacher's own exams with statistics. */
@Controller('analytics')
@Roles('teacher')
@UseGuards(RolesGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('exams')
  listExams(@CurrentUser() user: SessionUser, @Query() query: AnalyticsIndexQueryDto): Promise<AnalyticsExamSummary[]> {
    const { organizationId, ...filters } = query
    return this.analytics.listExams(user.userId, filters, organizationId)
  }
}

/** One exam's statistics and its exports. `ExamOwnerGuard`: another teacher's exam is a 404. */
@Controller('exams/:examId')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class ExamAnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly exports: ExportsService,
  ) {}

  @Get('analytics')
  getAnalytics(
    @Param('examId', ParseUuidPipe) examId: string,
    @Query() filters: ExamAnalyticsFiltersDto,
  ): Promise<ExamAnalyticsResponse> {
    return this.analytics.examAnalytics(examId, filters)
  }

  /**
   * 202: the job is queued; poll `GET /exports/{id}`. The same export still waiting is returned instead of a
   * second one, so `Idempotency-Key` is accepted (and checked against its documented length) but not needed.
   */
  @Post('exports')
  @HttpCode(HttpStatus.ACCEPTED)
  createExport(
    @CurrentExam() exam: ExamAccessInfo,
    @CurrentUser() user: SessionUser,
    @Body() body: CreateExportDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ): Promise<ExportJobResponse> {
    if (idempotencyKey !== undefined && (idempotencyKey.trim() === '' || idempotencyKey.length > IDEMPOTENCY_KEY_MAX)) {
      throw invalid('Idempotency-Key', `Use 1 to ${IDEMPOTENCY_KEY_MAX} characters.`)
    }
    return this.exports.create(exam, user.userId, body)
  }
}

/** GET /exports/{exportId}: progress, failure or download link, for the teacher who asked only. */
@Controller('exports')
@Roles('teacher')
@UseGuards(RolesGuard)
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get(':exportId')
  get(@Param('exportId', ParseUuidPipe) exportId: string, @CurrentUser() user: SessionUser): Promise<ExportJobResponse> {
    return this.exports.get(exportId, user.userId)
  }
}

/**
 * GET /analytics/live: Server-Sent Events saying which exam's numbers changed (`changed`), plus `ready` and a
 * `ping` heartbeat. Teachers get their own exams, admins every exam. Scores never travel on the stream.
 */
@Controller('analytics')
@Roles('teacher', 'admin')
@UseGuards(RolesGuard)
export class AnalyticsLiveController {
  constructor(
    private readonly live: AnalyticsLiveService,
    private readonly sessions: SessionService,
  ) {}

  @Get('live')
  stream(@CurrentAuth() auth: AuthContext, @Req() req: Request, @Res() res: Response): void {
    res.status(HttpStatus.OK).set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no', // Nginx must not buffer the stream.
      Connection: 'keep-alive',
    })
    res.flushHeaders()
    const audience = auth.role === 'admin' ? { role: 'admin' as const } : { role: 'teacher' as const, userId: auth.userId }
    const stillSignedIn = () => this.sessions.isActive(req.sessionID, auth.userId)
    const subscription = this.live.stream(audience, stillSignedIn).subscribe({
      next: ({ type, data }) => {
        res.write(type === 'ping' ? ': ping\n\n' : `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
      },
      complete: () => res.end(),
    })
    res.on('close', () => subscription.unsubscribe())
  }
}

/**
 * GET /admin/statistics (AdminPlatformStatistics). Declared here, not in access-control, because Analytics
 * already imports AccessControlModule (the other way round would be circular). Admin only.
 */
@Controller('admin')
@Roles('admin')
@UseGuards(RolesGuard)
export class AdminStatisticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('statistics')
  getStatistics(@Query() filters: PlatformStatisticsFiltersDto): Promise<AnalyticsPlatformStatistics> {
    return this.analytics.platformStatistics(filters)
  }
}
