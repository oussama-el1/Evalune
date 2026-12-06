// Owner: Member 3
import { Transform } from 'class-transformer'
import { IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator'
import type { SetFinalGradeRequest } from '@evalune/contracts'

/**
 * PUT /answers/{answerId}/final-grade. The upper bound (the question's points) is checked in the service,
 * which knows the question. A blank comment is stored as null.
 */
export class SetFinalGradeDto implements SetFinalGradeRequest {
  @IsNumber({ allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 }, { message: 'The score must be a number with at most 2 decimals.' })
  @Min(0)
  score!: number

  @Transform(({ value }) => (typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value))
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string | null
}
