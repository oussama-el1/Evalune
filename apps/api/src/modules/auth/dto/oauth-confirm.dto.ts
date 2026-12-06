import { IsNotEmpty, IsString, MaxLength } from 'class-validator'
import type { OAuthConfirmRequest } from '@evalune/contracts'

export class OAuthConfirmDto implements OAuthConfirmRequest {
  @MaxLength(256, { message: 'Use 256 characters at most.' })
  @IsNotEmpty({ message: 'Enter your password.' })
  @IsString({ message: 'Enter your password.' })
  password!: string
}
