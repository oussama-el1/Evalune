import { Body, Controller, Get, Param, Put, UseGuards } from "@nestjs/common";
import { Roles } from "../access-control/decorators/roles.decorators";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { LocationRuleResponse } from "@evalune/contracts";
import { LocationService } from "./location.service";
import { ExamAccessInfo } from "../exams/exams.service";
import { ExamOwnerGuard } from "../access-control/guards/exam-owner.guard";
import { CurrentExam } from "../exams/decorators/current-exam.decorator";
import { CurrentAuth } from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateLocationRuleRequestDto } from "./dto/update-location-rule.dto";
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'





@UseGuards(RolesGuard)
@Controller('exams')
@Roles('teacher' , 'student')
export class LocationController
{
    constructor(private readonly locationService : LocationService){}

@UseGuards(ExamOwnerGuard)
@Get(':examId/location-rule')
async getLocationRule(@Param('examId', ParseUuidPipe ) examId : string) : Promise<LocationRuleResponse | null>
{
    return await this.locationService.getRule(examId);
}

@UseGuards(ExamOwnerGuard)
@Roles('teacher')
@Put(':examId/location-rule')
async UpdateLocatioRule (@CurrentExam() exam : ExamAccessInfo , @Body() dto : UpdateLocationRuleRequestDto , @CurrentAuth() auth : AuthContext) : Promise<LocationRuleResponse | null>
{
    return await this.locationService.updateLocationRule(exam, dto, auth)
}


}
