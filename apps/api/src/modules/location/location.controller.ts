import { Body, Controller, Get, HttpStatus, Param, Put, Res, UseGuards } from "@nestjs/common";
import { Roles } from "../access-control/decorators/roles.decorators";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { LocationRuleResponse, RoomCodeResponse } from "@evalune/contracts";
import { LocationService } from "./location.service";
import { ExamAccessInfo } from "../exams/exams.service";
import { ExamOwnerGuard } from "../access-control/guards/exam-owner.guard";
import { CurrentExam } from "../exams/decorators/current-exam.decorator";
import { CurrentAuth } from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { AppError } from "../../common/errors/app-error";
import { ExamTypeGuard } from "../access-control/guards/exam-type.guard";
import { TypeOfExam } from "../access-control/decorators/exam-types.decorator";
import type { Response } from 'express'

@Controller('exams')
@Roles('teacher', 'student')
@UseGuards(RolesGuard)
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Get(':examId/location-rule')
  @UseGuards(ExamOwnerGuard)
  async getLocationRule(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext, @CurrentExam() exam: ExamAccessInfo, @Res() response: Response,): Promise<void>
  {
    if (auth.role === 'student' && exam.type !== 'on_site')
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'This endpoint is only available for on_site exams.')

    const rule = auth.role === 'student'
      ? await this.locationService.getStudentRule(examId)
      : await this.locationService.getRule(examId)
    // Nest's Express adapter sends a bare null as an empty response.
      response.status(HttpStatus.OK).json(rule)
    }


    @Roles('teacher')
    @Put(':examId/location-rule')
    @UseGuards(ExamOwnerGuard)
    async UpdateLocationRule (@CurrentExam() exam : ExamAccessInfo , @Body() dto : UpdateLocationRuleRequestDto , @CurrentAuth() auth : AuthContext) : Promise<LocationRuleResponse | null>
    {
        return await this.locationService.updateLocationRule(exam, dto, auth)
    }

    @Roles('teacher')
    @Get(':examId/room-code')
    @TypeOfExam('on_site')
    @UseGuards(ExamOwnerGuard, ExamTypeGuard)
    async  getRoomCode(@Param('examId', ParseUuidPipe) examId : string) : Promise<RoomCodeResponse>
    {
        return await this.locationService.getRoomCode(examId)
    }

}
