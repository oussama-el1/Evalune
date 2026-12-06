import {
  Difficulty,
  QuestionType,
  type QuestionBankQuery,
  type QuestionBankSortDirection,
  type QuestionBankSortField,
} from '@evalune/contracts'
import { Transform } from 'class-transformer'
import {
  ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsEnum, IsIn, IsInt, IsNotEmpty,
  IsString, Max, MaxLength, Min, ValidateIf,
} from 'class-validator'

const sortFields = ['createdAt', 'updatedAt', 'text', 'points'] satisfies QuestionBankSortField[]
const sortDirections = ['asc', 'desc'] satisfies QuestionBankSortDirection[]

function trim(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value
}

function parsePositiveInteger(value: unknown): unknown {
  // Leave malformed values for validation. Number() alone also accepts exponents, hex, and arrays.
  return typeof value === 'string' && /^[1-9][0-9]*$/.test(value) ? Number(value) : value
}

export class QuestionBankQueryDto implements QuestionBankQuery {
  @ValidateIf((_query, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @MaxLength(100)
  q?: string

  @ValidateIf((_query, value) => value !== undefined)
  @IsEnum(QuestionType)
  type?: QuestionType

  @ValidateIf((_query, value) => value !== undefined)
  @IsEnum(Difficulty)
  difficulty?: Difficulty

  @ValidateIf((_query, value) => value !== undefined)
  @Transform(({ value }) => {
    if (typeof value === 'string') return [value.trim()]
    return Array.isArray(value) ? value.map(trim) : value
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @ArrayUnique()
  tags?: string[]

  @IsIn(sortFields)
  sortBy: QuestionBankSortField = 'createdAt'

  @IsIn(sortDirections)
  sortDir: QuestionBankSortDirection = 'desc'

  @Transform(({ value }) => parsePositiveInteger(value))
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  page = 1

  @Transform(({ value }) => parsePositiveInteger(value))
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25
}
