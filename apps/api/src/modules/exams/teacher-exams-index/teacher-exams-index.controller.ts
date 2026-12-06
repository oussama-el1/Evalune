import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common'
import type { TeacherExamListResponse } from '@evalune/contracts'
import { Roles } from '../../access-control/decorators/roles.decorators'
import { RolesGuard } from '../../access-control/guards/roles.guard'
import { CurrentUser } from '../../auth/session/current-user.decorator'
import type { SessionUser } from '../../auth/session/session.types'
import { organizationNotFound } from '../../organizations/organization-errors'
import { TeacherExamListQueryDto } from '../dto/teacher-exam-list-query.dto'
import { TeacherExamsIndexService } from './teacher-exams-index.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class TeacherExamsIndexController {
  constructor(private readonly examsIndex: TeacherExamsIndexService) {}

  @Get('organizations/:organizationId/exams')
  @HttpCode(HttpStatus.OK)
  list(
    @CurrentUser() user: SessionUser,
    @Param('organizationId', new ParseUUIDPipe({ exceptionFactory: organizationNotFound })) organizationId: string,
    @Query() query: TeacherExamListQueryDto,
  ): Promise<TeacherExamListResponse> {
    return this.examsIndex.list(organizationId, user.userId, query)
  }
}
