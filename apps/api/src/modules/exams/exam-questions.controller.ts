import { Body, Controller, Get, HttpCode, HttpStatus, Param, Put, UseGuards } from '@nestjs/common'
import type { ExamQuestionSelectionResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { ReplaceExamQuestionsDto } from './dto/replace-exam-questions.dto'
import { ExamQuestionsService } from './exam-questions.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class ExamQuestionsController {
  constructor(private readonly examQuestions: ExamQuestionsService) {}

  @Get('exams/:examId/questions')
  @HttpCode(HttpStatus.OK)
  getOwned(
    @SignedIn() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
  ): Promise<ExamQuestionSelectionResponse> {
    return this.examQuestions.getOwned(examId, user.userId)
  }

  /** Completely replace the authenticated owner's ordered draft-exam question selection. */
  @Put('exams/:examId/questions')
  @HttpCode(HttpStatus.OK)
  replaceOwned(
    @SignedIn() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
    @Body() dto: ReplaceExamQuestionsDto,
  ): Promise<ExamQuestionSelectionResponse> {
    return this.examQuestions.replaceOwned(examId, user.userId, dto.questionIds)
  }
}
