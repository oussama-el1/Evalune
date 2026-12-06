import { IsUUID } from 'class-validator'
import type { TransferOwnershipRequest } from '@evalune/contracts'

export class TransferOwnershipDto implements TransferOwnershipRequest {
  @IsUUID('all', { message: 'Choose a teacher of this organization.' })
  membershipId!: string
}
