import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator'
import type { LoginRequest } from '@evalune/contracts'
import { IsEmailField } from './is-email-field.decorator'

export class LoginDto implements LoginRequest {
  @IsEmailField()
  email!: string

  @IsString({ message: 'Enter your password.' })
  @IsNotEmpty({ message: 'Enter your password.' })
  @MaxLength(256)
  password!: string

  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean
}
