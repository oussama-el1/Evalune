import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from "@nestjs/common";
import { IntegrityService } from "./integrity.service";
import { ParseUuidPipe } from "../../common/validation/parse-uuid.pipe";
import { CurrentAuth} from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import type { GetIntegrityPolicyResponse, IntegrityPolicyResponse, SystemCheckLobbyResponse, SystemCheckResponse } from "@evalune/contracts";
import { Roles } from "../access-control/decorators/roles.decorators";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { ExamOwnerGuard } from "../access-control/guards/exam-owner.guard";
import { ExamAccessInfo } from "../exams/exams.service";
import { CurrentExam } from "../exams/decorators/current-exam.decorator";
import { Request } from "express";
import { SubmitSystemCheckDto } from "./dto/submit-system-check.dto";
import { AttemptOwnerGuard } from "../access-control/guards/attempt-owner.guard";
import { ExamInvitationGuard } from "../access-control/guards/exam-invitations.guard";



@UseGuards(RolesGuard , ExamOwnerGuard)
@Controller('exams')
@Roles('student' , 'teacher')
export class IntegrityController
{
    constructor(private readonly integrityService : IntegrityService) {}

@Get(':examId/integrity-policy')
async getPolicy(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext,): Promise<GetIntegrityPolicyResponse>
{
    return await  this.integrityService.getPolicy(examId, auth)
}

@Roles('teacher')
@Put(':examId/integrity-policy')
async updatePolicy(@Param('examId', ParseUuidPipe) examId: string, @Body() dto : UpdateIntegrityPolicyRequestDto, @CurrentAuth() auth: AuthContext, @CurrentExam() exam : ExamAccessInfo ): Promise<IntegrityPolicyResponse>
{
    return await  this.integrityService.updatePolicy(examId, dto, auth , exam)
}


@Roles('student')
@Get(':examId/system-check-policy')
async getSystemCheckPolicy(@Param('examId', ParseUuidPipe) examId: string , @CurrentAuth() auth: AuthContext): Promise<SystemCheckLobbyResponse>
{
  return await this.integrityService.getSystemCheckPolicy(examId , auth);
}



}
