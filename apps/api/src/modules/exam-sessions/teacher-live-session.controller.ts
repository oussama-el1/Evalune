import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from '@nestjs/common'
import { AttemptStatus } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { TeacherLiveSessionService } from './teacher-live-session.service'

@Controller('exams/:examId/live-session')
@Roles('teacher')
@UseGuards(RolesGuard, ExamOwnerGuard)
export class TeacherLiveSessionController {
  constructor(private readonly live: TeacherLiveSessionService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  read(@Param('examId', ParseUuidPipe) examId: string, @CurrentUser() user: SessionUser) {
    return this.live.read(examId, user.userId)
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  initialize(@Param('examId', ParseUuidPipe) examId: string, @CurrentUser() user: SessionUser, @Body() body: unknown) {
    emptyBody(body)
    return this.live.read(examId, user.userId, true)
  }

  @Get('attempts')
  @Header('Cache-Control', 'no-store')
  attempts(@Param('examId', ParseUuidPipe) examId: string, @CurrentUser() user: SessionUser,
    @Query() query: Record<string, unknown>) {
    const { page = '1', status, search, alerts } = query
    if (Object.keys(query).some(key => !['page', 'status', 'search', 'alerts'].includes(key)) ||
      typeof page !== 'string' || !/^[1-9][0-9]{0,5}$/.test(page) ||
      (status !== undefined && !Object.values(AttemptStatus).includes(status as AttemptStatus)) ||
      (search !== undefined && (typeof search !== 'string' || search.length > 120)) ||
      (alerts !== undefined && alerts !== 'true')) throw invalidRequest()
    return this.live.attempts(examId, user.userId, Number(page), status as AttemptStatus | undefined, search?.trim(), alerts === 'true')
  }

  @Get('attempts/:attemptId/events')
  @Header('Cache-Control', 'no-store')
  attemptEvents(@Param('examId', ParseUuidPipe) examId: string, @Param('attemptId', ParseUuidPipe) attemptId: string,
    @CurrentUser() user: SessionUser) {
    return this.live.attemptEvents(examId, user.userId, attemptId)
  }

  @Post('end')
  @HttpCode(HttpStatus.OK)
  end(@Param('examId', ParseUuidPipe) examId: string, @CurrentUser() user: SessionUser, @Body() body: unknown) {
    if (!body || typeof body !== 'object' || !('confirm' in body) || body.confirm !== true || Object.keys(body).length !== 1) {
      throw invalidRequest()
    }
    return this.live.end(examId, user.userId)
  }
}

function emptyBody(body: unknown) {
  if (body !== undefined && (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)) {
    throw invalidRequest()
  }
}

function invalidRequest() {
  return new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid live session request.')
}
