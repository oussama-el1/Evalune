import { IsString, Matches } from 'class-validator'
import type { AcceptOrganizationInvitationRequest } from '@evalune/contracts'

export class AcceptInvitationDto implements AcceptOrganizationInvitationRequest {
  @IsString({ message: 'This link is invalid.' })
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This link is invalid.' })
  token!: string
}
