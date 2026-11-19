import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, MaxLength } from 'class-validator'
import type { InviteTeachersRequest } from '@evalune/contracts'
import { normalizeEmail } from '../../users/email'
import { MAX_INVITES_PER_REQUEST } from '../organization-rules'

function normalizeEachEmail({ value }: { value: unknown }): unknown {
  if (!Array.isArray(value)) return value
  return value.map((item) => (typeof item === 'string' ? normalizeEmail(item) : item))
}

export class InviteTeachersDto implements InviteTeachersRequest {
  @Transform(normalizeEachEmail)
  @IsArray({ message: 'Enter at least one email address.' })
  @ArrayMinSize(1, { message: 'Enter at least one email address.' })
  @ArrayMaxSize(MAX_INVITES_PER_REQUEST, { message: `Invite ${MAX_INVITES_PER_REQUEST} addresses at most at a time.` })
  @IsEmail({}, { each: true, message: 'One of these email addresses is not valid.' })
  @MaxLength(254, { each: true, message: 'One of these email addresses is too long.' })
  emails!: string[]
}
