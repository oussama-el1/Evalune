import { IsUUID } from 'class-validator'
import type { SendContactRequest } from '@evalune/contracts'

/** `POST /contacts { userId }` */
export class SendContactRequestDto implements SendContactRequest {
  @IsUUID('all', { message: 'Choose a person from the search results.' })
  userId!: string
}
