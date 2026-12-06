import type { InviteContactsRequest } from '@evalune/contracts'
import { IsUserIdList } from '../../users/dto/is-user-id-list.decorator'
import { MAX_INVITES_PER_REQUEST } from '../organization-rules'

export class InviteTeacherContactsDto implements InviteContactsRequest {
  @IsUserIdList(MAX_INVITES_PER_REQUEST)
  userIds!: string[]
}
