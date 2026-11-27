import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common'
import type { CreateDraftExamResponse } from '@evalune/contracts'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { organizationNotFound } from '../organizations/organization-errors'
import { CreateDraftExamDto } from './dto/create-draft-exam.dto'
import { DraftExamsService } from './draft-exams.service'

const OrganizationId = new ParseUUIDPipe({ exceptionFactory: organizationNotFound })

@Controller('organizations/:organizationId/exams')
@Roles('teacher')
@UseGuards(RolesGuard)
export class DraftExamsController {
  constructor(private readonly drafts: DraftExamsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  create(
    @SignedIn() user: SessionUser,
    @Param('organizationId', OrganizationId) organizationId: string,
    @Body() dto: CreateDraftExamDto,
  ): Promise<CreateDraftExamResponse> {
    return this.drafts.create(organizationId, user.userId, dto)
  }
}
