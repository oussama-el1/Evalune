// Owner: Member 3
import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common'
import type {
  GradingOverviewResponse,
  QcmSummaryResponse,
  RegradeQcmResponse,
  ShortAnswerQueueResponse,
} from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { ShortAnswerQueueQueryDto } from './dto/short-answer-queue-query.dto'
import { GradingService } from './grading.service'
import { ShortAnswerGradingService } from './short-answer-grading.service'

/** The exam owner's grading screens (authorization-matrix: owner only). */
@Controller('exams/:examId/grading')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class ExamGradingController {
  constructor(
    private readonly grading: GradingService,
    private readonly shortAnswers: ShortAnswerGradingService,
  ) {}

  @Get()
  getOverview(@Param('examId', ParseUuidPipe) examId: string): Promise<GradingOverviewResponse> {
    return this.grading.getOverview(examId)
  }

  @Get('qcm')
  getQcmSummary(@Param('examId', ParseUuidPipe) examId: string): Promise<QcmSummaryResponse> {
    return this.grading.getQcmSummary(examId)
  }

  @Post('qcm/regrade')
  @HttpCode(HttpStatus.OK)
  regradeQcm(@CurrentExam() exam: ExamAccessInfo, @CurrentUser() user: SessionUser): Promise<RegradeQcmResponse> {
    return this.grading.regradeQcm(exam, user.userId)
  }

  @Get('short-answers')
  listShortAnswers(
    @Param('examId', ParseUuidPipe) examId: string,
    @Query() query: ShortAnswerQueueQueryDto,
  ): Promise<ShortAnswerQueueResponse> {
    return this.shortAnswers.listShortAnswers(examId, query)
  }
}
