import { Body, Controller, Get, Param, Put, UseGuards } from "@nestjs/common";
import { IntegrityService } from "./integrity.service";
import { ParseUuidPipe } from "../../common/validation/parse-uuid.pipe";
import { CurrentAuth} from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import type { IntegrityPolicyResponse } from "@evalune/contracts";
import { Roles } from "../access-control/decorators/roles.decorators";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { ExamOwnerGuard } from "../access-control/guards/exam-owner.guard";
import { ExamAccessInfo } from "../exams/exams.service";
import { CurrentExam } from "../exams/decorators/current-exam.decorator";




@UseGuards(RolesGuard)
@Controller('exams')
@Roles('student' , 'teacher')
export class IntegrityController
{
    constructor(private readonly integrityService : IntegrityService) {}

@UseGuards(ExamOwnerGuard)
@Get(':examId/integrity-policy')
async getPolicy(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext,): Promise<IntegrityPolicyResponse>
{
    return await  this.integrityService.getPolicy(examId, auth)
}

@Roles('teacher')
@UseGuards(ExamOwnerGuard)
@Put(':examId/integrity-policy')
async updatePolicy(@Param('examId', ParseUuidPipe) examId: string, @Body() dto : UpdateIntegrityPolicyRequestDto, @CurrentAuth() auth: AuthContext, @CurrentExam() exam : ExamAccessInfo ): Promise<IntegrityPolicyResponse>
{
    return await  this.integrityService.updatePolicy(examId, dto, auth , exam)
}

}
