import { ExamType, ResultsVisibility, type PatchDraftExamRequest } from '@evalune/contracts'
import { Transform } from 'class-transformer'
import {
  IsBoolean, IsEnum, IsInt, IsISO8601, IsNotEmpty, IsOptional, IsString, Matches, Max, Min, ValidateIf,
} from 'class-validator'

const MAX_PRISMA_INT = 2_147_483_647
const ZONED_DATE_TIME = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/

/** Field validation only. Schedule relationships depend on the persisted draft. */
export class PatchDraftExamDto implements PatchDraftExamRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Title must be a string.' })
  @IsNotEmpty({ message: 'Title is required.' })
  title?: string

  @IsOptional()
  @IsString({ message: 'Description must be a string or null.' })
  description?: string | null

  @IsOptional()
  @IsString({ message: 'Group must be a string or null.' })
  group?: string | null

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ExamType)
  type?: ExamType

  @IsOptional()
  @Matches(ZONED_DATE_TIME, { message: 'Start must include a time and a timezone (Z or ±HH:MM).' })
  @IsISO8601({ strict: true, strictSeparator: true })
  windowStartsAt?: string | null

  @IsOptional()
  @Matches(ZONED_DATE_TIME, { message: 'End must include a time and a timezone (Z or ±HH:MM).' })
  @IsISO8601({ strict: true, strictSeparator: true })
  windowEndsAt?: string | null

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRISMA_INT)
  durationMinutes?: number | null

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRISMA_INT)
  lateJoinMinutes?: number | null

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  shuffleQuestions?: boolean

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  shuffleOptions?: boolean

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_PRISMA_INT)
  drawCount?: number | null

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ResultsVisibility)
  resultsVisibility?: ResultsVisibility
}
