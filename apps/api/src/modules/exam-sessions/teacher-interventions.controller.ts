import { Body, Controller, Get, Header, Headers, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common'
import { isUUID } from 'class-validator'
import { EXAM_CONNECTION_HEADER } from '@evalune/contracts'
import type { Request } from 'express'
import { AppError } from '../../common/errors/app-error'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { TeacherAddTimeDto, TeacherForceSubmitDto, TeacherMessageDto, TeacherReasonDto } from './dto/teacher-intervention.dto'
import { TeacherInterventionsService } from './teacher-interventions.service'

@Controller()
@UseGuards(RolesGuard)
export class TeacherInterventionsController {
  constructor(private readonly interventions: TeacherInterventionsService) {}

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/message')
  @HttpCode(HttpStatus.OK)
  message(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherMessageDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'message', message: body.message })
  }

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/add-time')
  @HttpCode(HttpStatus.OK)
  addTime(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherAddTimeDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'add-time', seconds: body.seconds })
  }

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/lock')
  @HttpCode(HttpStatus.OK)
  lock(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherReasonDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'lock', reason: body.reason })
  }

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/unlock')
  @HttpCode(HttpStatus.OK)
  unlock(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherReasonDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'unlock', reason: body.reason })
  }

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/force-submit')
  @HttpCode(HttpStatus.OK)
  forceSubmit(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherForceSubmitDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'force-submit', confirm: body.confirm })
  }

  @Roles('teacher')
  @Post('attempts/:attemptId/actions/admit')
  @HttpCode(HttpStatus.OK)
  admit(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherReasonDto) {
    return this.interventions.apply(id, user.userId, requestKey(key), { action: 'admit', reason: body.reason })
  }

  @Roles('teacher')
  @UseGuards(ExamOwnerGuard)
  @Post('exams/:examId/live-session/actions/message')
  @HttpCode(HttpStatus.OK)
  broadcast(@Param('examId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser,
    @Headers('idempotency-key') key: string, @Body() body: TeacherMessageDto) {
    return this.interventions.broadcast(id, user.userId, requestKey(key), body.message)
  }

  @Roles('student')
  @Get('attempts/:attemptId/teacher-messages')
  @Header('Cache-Control', 'no-store')
  messages(@Param('attemptId', ParseUuidPipe) id: string, @CurrentUser() user: SessionUser, @Req() request: Request) {
    return this.interventions.studentMessages(id, user.userId,
      { token: request.get(EXAM_CONNECTION_HEADER), sessionId: request.sessionID })
  }
}

function requestKey(key: unknown): string {
  if (typeof key !== 'string' || !isUUID(key, '4')) {
    throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'A UUID v4 Idempotency-Key is required.')
  }
  return key.toLowerCase()
}
