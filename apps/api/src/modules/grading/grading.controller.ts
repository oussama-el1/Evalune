// Owner: Member 3
import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common'
import type { RegradeQcmResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import { OrganizationScopeDto } from '../organizations/dto/organization-scope.dto'
import type { SessionUser } from '../auth/session/session.types'
import { CorrectAnswerKeyDto } from './dto/correct-answer-key.dto'
import { GradingService } from './grading.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class GradingController {
  constructor(private readonly grading: GradingService) {}

  @Get('grading/exams')
  listExams(@CurrentUser() user: SessionUser, @Query() scope: OrganizationScopeDto) {
    return this.grading.listExams(user.userId, scope.organizationId)
  }

  /** The exam id is in the body, so the service runs the exam owner checks itself. */
  @Patch('questions/:questionId/answer-key')
  correctAnswerKey(
    @Param('questionId', ParseUuidPipe) questionId: string,
    @Body() dto: CorrectAnswerKeyDto,
    @CurrentUser() user: SessionUser,
  ): Promise<RegradeQcmResponse> {
    return this.grading.correctAnswerKey(questionId, dto, user.userId)
  }
}
