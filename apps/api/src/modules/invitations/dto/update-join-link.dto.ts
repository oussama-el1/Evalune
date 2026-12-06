import { IsBoolean, IsInt, Max, Min, ValidateIf } from 'class-validator'
import type { UpdateExamJoinLinkRequest } from '@evalune/contracts'
import { InvitationPolicy } from '../invitation-rules'

const CAPACITY_MESSAGE = `Enter a whole number from 1 to ${InvitationPolicy.maxCapacity}, or leave it empty.`

export class UpdateJoinLinkDto implements UpdateExamJoinLinkRequest {
  @IsBoolean({ message: 'Choose whether the open link is on.' })
  enabled!: boolean

  @IsBoolean({ message: 'Choose whether joining needs your approval.' })
  requiresApproval!: boolean

  @ValidateIf((_dto, value) => value !== null)
  @IsInt({ message: CAPACITY_MESSAGE })
  @Min(1, { message: CAPACITY_MESSAGE })
  @Max(InvitationPolicy.maxCapacity, { message: CAPACITY_MESSAGE })
  capacity!: number | null
}
