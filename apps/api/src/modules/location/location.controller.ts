import { Body, Controller, Get, HttpStatus, Param, Put, Res, UseGuards } from '@nestjs/common'
import type { LocationRuleResponse } from '@evalune/contracts'
import type { Response } from 'express'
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
    @Res() response: Response,
  ): Promise<void> {
    const rule = await this.locationService.getRule(examId)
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
}
