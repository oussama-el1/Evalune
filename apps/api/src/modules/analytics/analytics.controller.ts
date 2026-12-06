// Owner: Member 3
// US-40: statistics and exports (authorization-matrix: exam statistics and exports = exam owner only).
import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common'
import type { AnalyticsExamSummary, ExamAnalyticsResponse, ExportJobResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { invalid } from '../grading/grading-data'
import { AnalyticsService } from './analytics.service'
import { AnalyticsIndexFiltersDto, ExamAnalyticsFiltersDto } from './dto/analytics-filters.dto'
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
  listExams(@CurrentUser() user: SessionUser, @Query() filters: AnalyticsIndexFiltersDto): Promise<AnalyticsExamSummary[]> {
    return this.analytics.listExams(user.userId, filters)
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
