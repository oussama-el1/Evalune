import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Put, Req, UseGuards } from '@nestjs/common'
import type { Request } from 'express'
import { EXAM_CONNECTION_HEADER } from '@evalune/contracts'
import type { AcceptExamRulesResponse, LiveSessionResponse, PrepareAttemptResponse, RecoverAttemptHttpResponse, SaveAttemptAnswerResponse, StartAttemptResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { ExamSessionsService } from './exam-sessions.service'
import { SaveAttemptAnswerDto } from './dto/save-attempt-answer.dto'

@Controller()
@UseGuards(RolesGuard)
export class ExamSessionsController {
  constructor(private readonly sessions: ExamSessionsService) {}

  @Get('exams/:examId/live-session')
  @Roles('teacher')
  getLive(@CurrentUser() user: SessionUser, @Param('examId', ParseUuidPipe) examId: string): Promise<LiveSessionResponse> {
    return this.sessions.liveSession(examId, user.userId, false)
  }

  @Post('exams/:examId/live-session')
  @HttpCode(HttpStatus.OK)
  @Roles('teacher')
  initializeLive(@CurrentUser() user: SessionUser, @Param('examId', ParseUuidPipe) examId: string): Promise<LiveSessionResponse> {
    return this.sessions.liveSession(examId, user.userId, true)
  }

  @Post('exams/:examId/attempts/prepare')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  prepare(@CurrentUser() user: SessionUser, @Param('examId', ParseUuidPipe) examId: string): Promise<PrepareAttemptResponse> {
    return this.sessions.prepare(examId, user.userId)
  }

  @Post('attempts/:attemptId/rules/accept')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  acceptRules(@CurrentUser() user: SessionUser, @Param('attemptId', ParseUuidPipe) attemptId: string): Promise<AcceptExamRulesResponse> {
    return this.sessions.acceptRules(attemptId, user.userId)
  }

  @Post('attempts/:attemptId/start')
  @HttpCode(HttpStatus.OK)
  @Roles('student')
  start(@CurrentUser() user: SessionUser, @Param('attemptId', ParseUuidPipe) attemptId: string): Promise<StartAttemptResponse> {
    return this.sessions.start(attemptId, user.userId)
  }

  @Get('attempts/:attemptId')
  @Header('Cache-Control', 'no-store')
  @Roles('student')
  recover(
    @CurrentUser() user: SessionUser,
    @Param('attemptId', ParseUuidPipe) attemptId: string,
    @Req() request: Request,
  ): Promise<RecoverAttemptHttpResponse> {
    const token = request.get(EXAM_CONNECTION_HEADER)
    return this.sessions.recover(attemptId, user.userId,
      token === undefined ? undefined : { token, sessionId: request.sessionID })
  }

  @Put('attempts/:attemptId/answers/:questionId')
  @Roles('student')
  saveAnswer(
    @CurrentUser() user: SessionUser,
    @Param('attemptId', ParseUuidPipe) attemptId: string,
    @Param('questionId', ParseUuidPipe) questionId: string,
    @Body() dto: SaveAttemptAnswerDto,
    @Req() request: Request,
  ): Promise<SaveAttemptAnswerResponse> {
    return this.sessions.saveAnswer(attemptId, questionId, user.userId, dto,
      { token: request.get(EXAM_CONNECTION_HEADER), sessionId: request.sessionID })
  }
}
