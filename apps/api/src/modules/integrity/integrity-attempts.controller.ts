import { IntegrityEventResponse, SystemCheckResponse } from "@evalune/contracts";
import { Controller, UseGuards, Post, Param, Body, Req, HttpStatus, HttpCode } from "@nestjs/common";
import { ParseUuidPipe } from "../../common/validation/parse-uuid.pipe";
import { AuthContext } from "../access-control/auth-context";
import { Roles } from "../access-control/decorators/roles.decorators";
import { AttemptOwnerGuard } from "../access-control/guards/attempt-owner.guard";
import { ExamInvitationGuard } from "../access-control/guards/exam-invitations.guard";
import { RolesGuard } from "../access-control/guards/roles.guard";
import { CurrentAuth } from "../auth/session/current-user.decorator";
import { SubmitSystemCheckDto } from "./dto/submit-system-check.dto";
import { IntegrityService } from "./integrity.service";
import { Request } from "express";
import { SubmitIntegrityEventsDto } from "./dto/submit-integrity-events.dto";





@Controller('attempts')
@UseGuards(RolesGuard, AttemptOwnerGuard , ExamInvitationGuard)
@Roles('student')
export class IntegrityAttemptsController
{
  constructor(private readonly integrityService: IntegrityService) {}

@HttpCode(HttpStatus.OK)
@Post(':attemptId/system-checks')
async submitSystemCheck(@Param('attemptId', ParseUuidPipe) attemptId: string, @Body() dto: SubmitSystemCheckDto, @CurrentAuth() auth: AuthContext, @Req() req: Request): Promise<SystemCheckResponse>
{
  return this.integrityService.submitSystemCheck(attemptId, dto, auth, req);
}


@HttpCode(HttpStatus.OK)
@Post(':attemptId/integrity-events')
async submitIntegrityEvents(@Param('attemptId', ParseUuidPipe) attemptId: string, @Body() dto: SubmitIntegrityEventsDto, @CurrentAuth() auth: AuthContext, @Req() req: Request,): Promise<IntegrityEventResponse>
{
  return this.integrityService.submitIntegrityEvents(attemptId, dto, auth, req,)
}




}