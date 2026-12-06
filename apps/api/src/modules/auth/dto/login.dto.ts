import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'
import type { LoginRequest } from '@evalune/contracts'
import { IsEmailField } from './is-email-field.decorator'

export class LoginDto implements LoginRequest {
  @IsEmailField()
  email!: string

  @MaxLength(256, { message: 'Use 256 characters at most.' })
  @IsNotEmpty({ message: 'Enter your password.' })
  @IsString({ message: 'Enter your password.' })
  password!: string

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean
}
