import { IsNotEmpty, IsString, MaxLength } from 'class-validator'
import type { OAuthLinkRequest } from '@evalune/contracts'

export class OAuthLinkDto implements OAuthLinkRequest {
  @MaxLength(256, { message: 'Use 256 characters at most.' })
  @IsNotEmpty({ message: 'Enter your password.' })
  @IsString({ message: 'Enter your password.' })
  password!: string
}
