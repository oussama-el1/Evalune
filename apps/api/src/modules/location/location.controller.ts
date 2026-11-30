import { Body, Controller, Get, HttpStatus, Param, Put, Res, UseGuards } from '@nestjs/common'
import type { LocationRuleResponse, RoomCodeResponse } from '@evalune/contracts'
import type { Response } from 'express'
import { AppError } from '../../common/errors/app-error'
import { TypeOfExam } from '../access-control/decorators/exam-types.decorator'
import { ExamTypeGuard } from '../access-control/guards/exam-type.guard'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import type { AuthContext } from '../access-control/auth-context'
import { Roles } from '../access-control/decorators/roles.decorators'
import { ExamOwnerGuard } from '../access-control/guards/exam-owner.guard'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { CurrentExam } from '../exams/decorators/current-exam.decorator'
import type { ExamAccessInfo } from '../exams/exams.service'
import { UpdateLocationRuleRequestDto } from './dto/update-location-rule.dto'
import { LocationService } from './location.service'

@Controller('exams')
@Roles('teacher', 'student')
@UseGuards(RolesGuard)
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Get(':examId/location-rule')
  @UseGuards(ExamOwnerGuard)
  async getLocationRule(
    @Param('examId', ParseUuidPipe) examId: string,
    @CurrentAuth() auth: AuthContext,
    @CurrentExam() exam: ExamAccessInfo,
    @Res() response: Response,
  ): Promise<void> {
    if (auth.role === 'student' && exam.type !== 'on_site') {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This endpoint is only available for on_site exams.')
    }
    const rule = auth.role === 'student'
      ? await this.locationService.getStudentRule(examId)
      : await this.locationService.getRule(examId)
    // Nest's Express adapter sends a bare null as an empty response.
    response.status(HttpStatus.OK).json(rule)
  }

  @Put(':examId/location-rule')
  @Roles('teacher')
  @UseGuards(ExamOwnerGuard)
  async updateLocationRule(
    @CurrentExam() exam: ExamAccessInfo,
    @Body() dto: UpdateLocationRuleRequestDto,
    @CurrentAuth() auth: AuthContext,
  ): Promise<LocationRuleResponse> {
    return this.locationService.updateLocationRule(exam, dto, auth)
  }

  @Get(':examId/room-code')
  @Roles('teacher')
  @TypeOfExam('on_site')
  @UseGuards(ExamOwnerGuard, ExamTypeGuard)
  async getRoomCode(@Param('examId', ParseUuidPipe) examId: string): Promise<RoomCodeResponse> {
    return this.locationService.getRoomCode(examId)
  }
}
