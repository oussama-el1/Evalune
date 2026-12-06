import type { InviteContactsRequest } from '@evalune/contracts'
import { IsUserIdList } from '../../users/dto/is-user-id-list.decorator'
import { InvitationPolicy } from '../invitation-rules'

export class InviteStudentContactsDto implements InviteContactsRequest {
  @IsUserIdList(InvitationPolicy.maxEmailsPerRequest)
  userIds!: string[]
}
