import { Transform } from 'class-transformer'
import type { InviteTeachersRequest } from '@evalune/contracts'
import { IsEmailList } from '../../auth/dto/is-email-list.decorator'
import { normalizeEmail } from '../../users/email'
import { MAX_INVITES_PER_REQUEST } from '../organization-rules'

function normalizeEachEmail({ value }: { value: unknown }): unknown {
  if (!Array.isArray(value)) return value
  return value.map((item) => (typeof item === 'string' ? normalizeEmail(item) : item))
}

export class InviteTeachersDto implements InviteTeachersRequest {
  @Transform(normalizeEachEmail)
  @IsEmailList(MAX_INVITES_PER_REQUEST)
  emails!: string[]
}
