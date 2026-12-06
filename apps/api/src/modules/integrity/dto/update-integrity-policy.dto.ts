import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator'
import { SecurityLevel, ViolationRule} from '../../../generated/prisma/client'
export class UpdateIntegrityPolicyRequestDto
{

  @IsEnum(SecurityLevel, {
    message: `securityLevel must be one of: ${Object.values(SecurityLevel).join(', ')}`,
  })
  securityLevel!: SecurityLevel

  @IsEnum(ViolationRule, {
    message: `violationRule must be one of: ${Object.values(ViolationRule).join(', ')}`,
  })
  violationRule!: ViolationRule

  @IsOptional()
  @IsInt({ message: 'violationThreshold must be an integer' })
  @Min(1, { message: 'violationThreshold must be at least 1' })
  @Max(2_147_483_647, { message: 'violationThreshold is too large' })
  violationThreshold?: number | null
}
