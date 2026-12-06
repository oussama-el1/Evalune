import { IsString, Matches } from 'class-validator'
import type { ForgotPasswordRequest, ResetPasswordRequest } from '@evalune/contracts'
import { IsAcceptablePassword } from '../password/is-acceptable-password.decorator'
import { IsEmailField } from './is-email-field.decorator'

export class ForgotPasswordDto implements ForgotPasswordRequest {
  @IsEmailField()
  email!: string
}

export class ResetPasswordDto implements ResetPasswordRequest {
  @IsString({ message: 'This link is invalid.' })
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This link is invalid.' })
  token!: string

  @IsAcceptablePassword()
  password!: string
}
