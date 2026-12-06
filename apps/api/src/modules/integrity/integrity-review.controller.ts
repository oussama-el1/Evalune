import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common'
import { Type } from 'class-transformer'
import { IsInt, Max, Min } from 'class-validator'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import type { AuthContext } from '../access-control/auth-context'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { IntegrityReviewService } from './integrity-review.service'

class IntegrityReviewPageQuery {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page = 1

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25
}

@Controller()
@UseGuards(RolesGuard)
@Roles('teacher')
export class IntegrityReviewController {
  constructor(private readonly review: IntegrityReviewService) {}

  @Get('teacher/integrity')
  listExams(@CurrentAuth() auth: AuthContext, @Query() query: IntegrityReviewPageQuery) {
    return this.review.listExams(auth.userId, query)
  }

  @Get('exams/:examId/integrity')
  @UseGuards(ExamOwnerGuard)
  listAttempts(
    @Param('examId', ParseUuidPipe) examId: string,
    @CurrentAuth() auth: AuthContext,
    @Query() query: IntegrityReviewPageQuery,
  ) {
    return this.review.listAttempts(examId, auth.userId, query)
  }
}
