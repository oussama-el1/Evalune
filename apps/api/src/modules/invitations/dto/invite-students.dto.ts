import { Transform } from 'class-transformer'
import type { InviteStudentsRequest } from '@evalune/contracts'
import { IsEmailList } from '../../auth/dto/is-email-list.decorator'
import { normalizeEmail } from '../../users/email'
import { InvitationPolicy } from '../invitation-rules'

const { maxEmailsPerRequest } = InvitationPolicy

function normalizeUniqueEmails({ value }: { value: unknown }): unknown {
  if (!Array.isArray(value)) return value

  const normalized = value.map((item) => (typeof item === 'string' ? normalizeEmail(item) : item))
  return [...new Set(normalized)]
}

export class InviteStudentsDto implements InviteStudentsRequest {
  @Transform(normalizeUniqueEmails)
  @IsEmailList(maxEmailsPerRequest)
  emails!: string[]
}
