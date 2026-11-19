import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { IntegrityService } from "./integrity.service";
import { ParseUuidPipe } from "../../common/validation/parse-uuid.pipe";
import { CurrentAuth } from "../auth/session/current-user.decorator";
import { AuthContext } from "../access-control/auth-context";
import { UpdateIntegrityPolicyRequestDto } from "./dto/update-integrity-policy.dto";
import type { IntegrityPolicyResponse } from "@evalune/contracts";





@Controller('exams')
export class IntegrityController
{
    constructor(private readonly integrityService : IntegrityService) {}

@Get(':examId/integrity-policy')
async getPolicy(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext,): Promise<IntegrityPolicyResponse>
{
    return await  this.integrityService.getPolicy(examId, auth)
}

@Put(':examId/integrity-policy')
async updatePolicy(@Param('examId', ParseUuidPipe) examId: string, @CurrentAuth() auth: AuthContext, @Body() dto : UpdateIntegrityPolicyRequestDto): Promise<IntegrityPolicyResponse>
{
    return await  this.integrityService.updatePolicy(examId, dto, auth)
}

}
