import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common'
import type { QuestionBankResponse, QuestionResponse, QuestionTagDiscoveryResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { QuestionBankQueryDto } from './dto/question-bank-query.dto'
import { QuestionTagQueryDto } from './dto/question-tag-query.dto'
import { CreateQuestionDto, UpdateQuestionDto } from './dto/question.dto'
import { toCreateQuestionInput } from './question-validation'
import { QuestionsService } from './questions.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class QuestionsController {
  constructor(private readonly questions: QuestionsService) {}

  @Get('organizations/:organizationId/questions')
  listOwned(
    @SignedIn() user: SessionUser,
    @Param('organizationId', ParseUuidPipe) organizationId: string,
    @Query() query: QuestionBankQueryDto,
  ): Promise<QuestionBankResponse> {
    return this.questions.listOwned(organizationId, user.userId, query)
  }

  @Get('organizations/:organizationId/questions/tags')
  listOwnedTags(
    @SignedIn() user: SessionUser,
    @Param('organizationId', ParseUuidPipe) organizationId: string,
    @Query() query: QuestionTagQueryDto,
  ): Promise<QuestionTagDiscoveryResponse> {
    return this.questions.listOwnedTags(organizationId, user.userId, query)
  }

  /** Create one manual question in the signed-in teacher's bank. */
  @Post('organizations/:organizationId/questions')
  @HttpCode(HttpStatus.OK)
  create(
    @SignedIn() user: SessionUser,
    @Param('organizationId', ParseUuidPipe) organizationId: string,
    @Body() dto: CreateQuestionDto,
  ): Promise<QuestionResponse> {
    return this.questions.create(organizationId, user.userId, toCreateQuestionInput(dto))
  }

  /** Load one question from the signed-in teacher's bank. */
  @Get('questions/:questionId')
  getOwned(
    @SignedIn() user: SessionUser,
    @Param('questionId', ParseUuidPipe) questionId: string,
  ): Promise<QuestionResponse> {
    return this.questions.getOwned(questionId, user.userId)
  }

  /** Edit one question in the signed-in teacher's bank. */
  @Patch('questions/:questionId')
  @HttpCode(HttpStatus.OK)
  updateOwned(
    @SignedIn() user: SessionUser,
    @Param('questionId', ParseUuidPipe) questionId: string,
    @Body() dto: UpdateQuestionDto,
  ): Promise<QuestionResponse> {
    return this.questions.updateOwned(questionId, user.userId, dto)
  }

  /** Delete an unused question, or archive it when database history still references it. */
  @Delete('questions/:questionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeOwned(
    @SignedIn() user: SessionUser,
    @Param('questionId', ParseUuidPipe) questionId: string,
  ): Promise<void> {
    return this.questions.removeOwned(questionId, user.userId)
  }
}
