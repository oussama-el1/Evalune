import type { QuestionTagDiscoveryQuery } from '@evalune/contracts'
import { Transform } from 'class-transformer'
import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator'
import { QUESTION_TAG_CURSOR_MAX_LENGTH } from '../question-tag-cursor'

export class QuestionTagQueryDto implements QuestionTagDiscoveryQuery {
  @ValidateIf((_query, value) => value !== undefined)
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(100)
  q?: string

  @Transform(({ value }) => typeof value === 'string' && /^[1-9][0-9]*$/.test(value) ? Number(value) : value)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50

  @ValidateIf((_query, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(QUESTION_TAG_CURSOR_MAX_LENGTH)
  cursor?: string
}
