// Owner: Member 3
import { Transform } from 'class-transformer'
import { IsOptional, IsString, Length } from 'class-validator'
import type { SimilarityDecisionRequest } from '@evalune/contracts'

/**
 * POST /similarity-pairs/{pairId}/dismiss and /escalate. The body is optional; a blank reason is stored as
 * null. The reason is kept in the audit log only (G3).
 */
export class SimilarityDecisionDto implements SimilarityDecisionRequest {
  @Transform(({ value }) => (typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value))
  @IsOptional()
  @IsString()
  @Length(3, 1000)
  reason?: string | null
}
