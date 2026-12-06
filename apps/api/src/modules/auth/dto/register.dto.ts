import { Equals } from 'class-validator'
import type { RegisterRequest } from '@evalune/contracts'
import { IsAcceptablePassword } from '../password/is-acceptable-password.decorator'
import { IsEmailField } from './is-email-field.decorator'
import { IsNameField } from './is-name-field.decorator'

/** `POST /auth/register` body. Messages match the AuthSignUp screen. */
export class RegisterDto implements RegisterRequest {
  @IsNameField()
  name!: string

  @IsEmailField()
  email!: string

  @IsAcceptablePassword()
  password!: string

  @Equals(true, { message: 'Accept the Terms of Service to continue.' })
  acceptTerms!: true
}
