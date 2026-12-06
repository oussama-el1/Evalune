import { Controller, Headers, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common'
import type { PublishExamResponse } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { ExamPublicationService } from './exam-publication.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class ExamPublicationController {
  constructor(private readonly publication: ExamPublicationService) {}

  @Post('exams/:examId/publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @CurrentUser() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ): Promise<PublishExamResponse> {
    if (idempotencyKey !== undefined) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Idempotency-Key is not supported.', {
        fieldErrors: { 'Idempotency-Key': ['Retry without this header; publication is idempotent by Exam state.'] },
      })
    }
    return this.publication.publishOwned(examId, user.userId)
  }
}
