import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common'
import type { CreateDraftExamResponse, PatchDraftExamResponse, PublishedExamOverviewResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { organizationNotFound } from '../organizations/organization-errors'
import { CreateDraftExamDto } from './dto/create-draft-exam.dto'
import { PatchDraftExamDto } from './dto/patch-draft-exam.dto'
import { DRAFT_EXAM_SETTINGS_PATH, DraftExamPatchBodyGuard } from './draft-exam-patch-body'
import { DraftExamsService } from './draft-exams.service'

const OrganizationId = new ParseUUIDPipe({ exceptionFactory: organizationNotFound })

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class DraftExamsController {
  constructor(private readonly drafts: DraftExamsService) {}

  @Post('organizations/:organizationId/exams')
  @HttpCode(HttpStatus.OK)
  create(
    @SignedIn() user: SessionUser,
    @Param('organizationId', OrganizationId) organizationId: string,
    @Body() dto: CreateDraftExamDto,
  ): Promise<CreateDraftExamResponse> {
    return this.drafts.create(organizationId, user.userId, dto)
  }

  @Get(DRAFT_EXAM_SETTINGS_PATH)
  @HttpCode(HttpStatus.OK)
  getOwned(
    @SignedIn() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
  ): Promise<PatchDraftExamResponse | PublishedExamOverviewResponse> {
    return this.drafts.getOwned(examId, user.userId)
  }

  @Patch(DRAFT_EXAM_SETTINGS_PATH)
  @HttpCode(HttpStatus.OK)
  @UseGuards(DraftExamPatchBodyGuard)
  patch(
    @SignedIn() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
    @Body() dto: PatchDraftExamDto,
  ): Promise<PatchDraftExamResponse> {
    return this.drafts.patchOwned(examId, user.userId, dto)
  }
}
