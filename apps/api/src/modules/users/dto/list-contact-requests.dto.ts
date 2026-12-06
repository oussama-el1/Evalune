import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import type { ContactRequestDirection } from '@evalune/contracts'

const DIRECTIONS: ContactRequestDirection[] = ['incoming', 'sent']

/** `GET /contacts/requests?direction=&cursor=` */
export class ListContactRequestsDto {
  @IsIn(DIRECTIONS, { message: 'Choose incoming or sent.' })
  direction!: ContactRequestDirection

  @IsOptional()
  @IsString({ message: 'This page link is not valid. Reload the list.' })
  @MaxLength(200, { message: 'This page link is not valid. Reload the list.' })
  cursor?: string
}
