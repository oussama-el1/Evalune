// Owner: Member 3
// US-38: publish results (authorization-matrix: exam owner only).
import { Controller, Get, Headers, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common'
import type { PublishResultsResponse, ResultsExamSummary, ResultsPublicationResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { OrganizationScopeDto } from '../organizations/dto/organization-scope.dto'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { invalid } from './grading-data'
import { ResultsPublicationService } from './results-publication.service'

const IDEMPOTENCY_KEY_MAX = 128

/** GET /results/exams: the teacher's results queue. */
@Controller('results')
@Roles('teacher')
@UseGuards(RolesGuard)
export class ResultsController {
  constructor(private readonly results: ResultsPublicationService) {}

  @Get('exams')
  listExams(@CurrentUser() user: SessionUser, @Query() scope: OrganizationScopeDto): Promise<ResultsExamSummary[]> {
    return this.results.listExams(user.userId, scope.organizationId)
  }
}

/** The owner's publication page and the publish command. */
@Controller('exams/:examId/results')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class ExamResultsController {
  constructor(private readonly results: ResultsPublicationService) {}

  @Get('publication')
  getPublication(@Param('examId', ParseUuidPipe) examId: string): Promise<ResultsPublicationResponse> {
    return this.results.getPublication(examId)
  }

  /**
   * Publishing is idempotent by state: a second call returns the first publication. So `Idempotency-Key`
   * is accepted (and checked against its documented length) but not needed.
   */
  @Post('publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @CurrentExam() exam: ExamAccessInfo,
    @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ): Promise<PublishResultsResponse> {
    if (idempotencyKey !== undefined && (idempotencyKey.trim() === '' || idempotencyKey.length > IDEMPOTENCY_KEY_MAX)) {
      throw invalid('Idempotency-Key', `Use 1 to ${IDEMPOTENCY_KEY_MAX} characters.`)
    }
    return this.results.publish(exam, user.userId)
  }
}
