import { IsEnum, IsInt, IsOptional, Min } from 'class-validator'
import { SecurityLevel, ViolationRule, type UpdateIntegrityPolicyDto } from '@evalune/contracts'

export class UpdateIntegrityPolicyRequestDto implements UpdateIntegrityPolicyDto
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
  violationThreshold?: number | null
}
