import { Transform } from 'class-transformer'
import { Equals, IsNotEmpty, IsString, MaxLength } from 'class-validator'
import type { RegisterRequest } from '@evalune/contracts'
import { IsAcceptablePassword } from '../password/is-acceptable-password.decorator'
import { IsEmailField } from './is-email-field.decorator'

/** `POST /auth/register` body. Messages match the AuthSignUp screen. */
export class RegisterDto implements RegisterRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Enter your full name.' })
  @IsNotEmpty({ message: 'Enter your full name.' })
  @MaxLength(100, { message: 'Use 100 characters at most.' }) // P10
  name!: string

  @IsEmailField()
  email!: string

  @IsAcceptablePassword()
  password!: string

  @Equals(true, { message: 'Accept the Terms of Service to continue.' })
  acceptTerms!: true
}
