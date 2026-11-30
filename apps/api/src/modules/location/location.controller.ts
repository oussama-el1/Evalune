import { Body, Controller, Get, Param, Put, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { Roles } from "../access-control/decorators/roles.decorators";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { GetLocationRuleResponse, LocationRuleResponse, RoomCodeResponse } from "@evalune/contracts";
import { LocationService } from "./location.service";
import { ExamAccessInfo } from "../exams/exams.service";
import { ExamOwnerGuard } from "../access-control/guards/exam-owner.guard";
import { CurrentExam } from "../exams/decorators/current-exam.decorator";
import { CurrentAuth } from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { ExamTypeGuard } from "../access-control/guards/exam-type.guard";
import { TypeOfExam } from "../access-control/decorators/exam-types.decorator";





@UseGuards(RolesGuard , ExamOwnerGuard , ExamTypeGuard)
@Controller('exams')
@Roles('teacher' , 'student')
@TypeOfExam('on_site')
export class LocationController
{
    constructor(private readonly locationService : LocationService){}

    @Get(':examId/location-rule')
    async getLocationRule(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext, @Res() response: Response<GetLocationRuleResponse>,
    ): Promise<void>
    {
        const rule = await this.locationService.getRule(examId, auth);
        response.json(rule); // if we gave nest a null return type it would have returned an empty object instead of null, so we have to handle the response manually here
    }

    @Roles('teacher')
    @Put(':examId/location-rule')
    async UpdateLocatioRule (@CurrentExam() exam : ExamAccessInfo , @Body() dto : UpdateLocationRuleRequestDto , @CurrentAuth() auth : AuthContext) : Promise<LocationRuleResponse>
    {
        return await this.locationService.updateLocationRule(exam, dto, auth)
    }

    @Roles('teacher')
    @Get(':examId/room-code')
    async  getRoomCode(@Param('examId', ParseUuidPipe) examId : string) : Promise<RoomCodeResponse>
    {
        return await this.locationService.getRoomCode(examId)
    }

}
