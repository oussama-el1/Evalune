import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, MaxLength } from 'class-validator'
import type { InviteStudentsRequest } from '@evalune/contracts'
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
  @IsArray({ message: 'Enter at least one email address.' })
  @ArrayMinSize(1, { message: 'Enter at least one email address.' })
  @ArrayMaxSize(maxEmailsPerRequest, { message: `Invite ${maxEmailsPerRequest} addresses at most at a time.` })
  @IsEmail({}, { each: true, message: 'One of these email addresses is not valid.' })
  @MaxLength(254, { each: true, message: 'One of these email addresses is too long.' })
  emails!: string[]
}
