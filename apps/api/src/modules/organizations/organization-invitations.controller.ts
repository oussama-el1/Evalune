import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common'
import type { UserOrganization } from '@evalune/contracts'
import type { AuthContext } from '../access-control/auth-context'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { AcceptInvitationDto } from './dto/accept-invitation.dto'
import { OrganizationInvitationsService } from './organization-invitations.service'

@Controller('organization-invitations')
export class OrganizationInvitationsController {
  constructor(private readonly invitations: OrganizationInvitationsService) {}

  /** postOrganizationInvitationsAccept: 200, 403, 404, 409, 422. */
  @Post('accept')
  @HttpCode(HttpStatus.OK)
  accept(@CurrentAuth() auth: AuthContext, @Body() dto: AcceptInvitationDto): Promise<UserOrganization> {
    return this.invitations.accept(dto.token, auth)
  }
}
