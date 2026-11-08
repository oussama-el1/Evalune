import { Transform } from 'class-transformer'
import { IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'
import type { LoginRequest } from '@evalune/contracts'
import { normalizeEmail } from '../../users/email'

export class LoginDto implements LoginRequest {
  @Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value))
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email!: string

  @IsString({ message: 'Enter your password.' })
  @IsNotEmpty({ message: 'Enter your password.' })
  @MaxLength(256)
  password!: string

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean
}
