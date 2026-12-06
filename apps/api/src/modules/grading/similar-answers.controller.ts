// Owner: Member 3
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common'
import type { SimilarAnswerPair, SimilarAnswersResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { SimilarAnswersQueryDto } from './dto/similar-answers-query.dto'
import { SimilarityDecisionDto } from './dto/similarity-decision.dto'
import { SimilarAnswersService } from './similar-answers.service'

/** US-36, the exam owner's similar-answers screen (authorization-matrix: owner only). */
@Controller('exams/:examId/similar-answers')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class ExamSimilarAnswersController {
  constructor(private readonly similar: SimilarAnswersService) {}

  @Get()
  list(
    @Param('examId', ParseUuidPipe) examId: string,
    @Query() query: SimilarAnswersQueryDto,
  ): Promise<SimilarAnswersResponse> {
    return this.similar.listPairs(examId, query)
  }

  /** Queues a check of every short question. 202: the pairs arrive when the check is done (poll the GET). */
  @Post('check')
  @HttpCode(HttpStatus.ACCEPTED)
  check(@CurrentExam() exam: ExamAccessInfo, @CurrentUser() user: SessionUser): Promise<SimilarAnswersResponse> {
    return this.similar.requestCheck(exam, user.userId)
  }
}

/**
 * US-36, one pair. The path has a pair id, not an exam id, so ExamOwnerGuard can't run: the service repeats
 * its checks (exam owner, organization member, writable organization) and answers 404 otherwise.
 */
@Controller('similarity-pairs/:pairId')
@Roles('teacher')
@UseGuards(RolesGuard)
export class SimilarityPairsController {
  constructor(private readonly similar: SimilarAnswersService) {}

  @Post('dismiss')
  @HttpCode(HttpStatus.OK)
  dismiss(
    @Param('pairId', ParseUuidPipe) pairId: string,
    @Body() dto: SimilarityDecisionDto,
    @CurrentUser() user: SessionUser,
  ): Promise<SimilarAnswerPair> {
    return this.similar.dismiss(pairId, dto, user.userId)
  }

  @Post('escalate')
  @HttpCode(HttpStatus.OK)
  escalate(
    @Param('pairId', ParseUuidPipe) pairId: string,
    @Body() dto: SimilarityDecisionDto,
    @CurrentUser() user: SessionUser,
  ): Promise<SimilarAnswerPair> {
    return this.similar.escalate(pairId, dto, user.userId)
  }
}
