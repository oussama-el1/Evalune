import { IsString, Matches } from 'class-validator'
import type { ConfirmEmailRequest, ResendVerificationRequest } from '@evalune/contracts'
import { IsEmailField } from './is-email-field.decorator'

export class ConfirmEmailDto implements ConfirmEmailRequest {
  @IsString({ message: 'This link is invalid.' })
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This link is invalid.' })
  token!: string
}

export class ResendVerificationDto implements ResendVerificationRequest {
  @IsEmailField()
  email!: string
}
