import { applyDecorators } from '@nestjs/common'
import { Transform, Type } from 'class-transformer'
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator'
import {
  Difficulty,
  QuestionType,
  type QuestionOption,
  type UpdateQuestionRequest,
} from '@evalune/contracts'

const MAX_POINTS = 9_999.99

function trimString(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value
}

function trimStrings(value: unknown): unknown {
  return Array.isArray(value) ? value.map(trimString) : value
}

function IsQuestionText(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => trimString(value)),
    IsString({ message: 'Enter the question text.' }),
    IsNotEmpty({ message: 'Enter the question text.' }),
  )
}

function IsQuestionOptions(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined),
    IsArray({ message: 'Options must be an array.' }),
    ValidateNested({ each: true }),
    Type(() => QuestionOptionDto),
  )
}

function IsCorrectOptionIds(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined),
    Transform(({ value }) => trimStrings(value)),
    IsArray({ message: 'Correct option ids must be an array.' }),
    IsString({ each: true, message: 'Every correct option id must be text.' }),
    IsNotEmpty({ each: true, message: 'Correct option ids cannot be blank.' }),
    ArrayUnique({ message: 'Correct option ids must be unique.' }),
  )
}

function IsQuestionPoints(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined),
    IsNumber(
      { allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 },
      { message: 'Points must be a number with at most 2 decimal places.' },
    ),
    Min(0.01, { message: 'Points must be greater than 0.' }),
    Max(MAX_POINTS, { message: `Points must be at most ${MAX_POINTS}.` }),
  )
}

function IsQuestionTags(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined),
    Transform(({ value }) => trimStrings(value)),
    IsArray({ message: 'Tags must be an array.' }),
    IsString({ each: true, message: 'Every tag must be text.' }),
    IsNotEmpty({ each: true, message: 'Tags cannot be blank.' }),
    ArrayUnique({ message: 'Tags must be unique.' }),
  )
}

function IsNullableString(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined && value !== null),
    Transform(({ value }) => trimString(value)),
    IsString(),
  )
}

function IsNullableUuid(): PropertyDecorator {
  return applyDecorators(
    ValidateIf((_object, value) => value !== undefined && value !== null),
    IsUUID('all', { message: 'Image file id must be a UUID.' }),
  )
}

export class QuestionOptionDto implements QuestionOption {
  @Transform(({ value }) => trimString(value))
  @IsNotEmpty({ message: 'Option ids cannot be blank.' })
  @IsString({ message: 'Option ids must be text.' })
  id!: string

  @Transform(({ value }) => trimString(value))
  @IsNotEmpty({ message: 'Option text cannot be blank.' })
  @IsString({ message: 'Option text must be text.' })
  text!: string
}

/** Shape validation for POST. Cross-field rules are enforced by toCreateQuestionInput(). */
export class CreateQuestionDto {
  @IsIn(Object.values(QuestionType), { message: 'Choose a valid question type.' })
  type!: QuestionType

  @IsQuestionText()
  text!: string

  @IsQuestionOptions()
  options?: QuestionOptionDto[]

  @IsCorrectOptionIds()
  correctOptionIds?: string[]

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  partialCredit?: boolean

  @IsNullableString()
  referenceAnswer?: string | null

  @IsNullableString()
  gradingNotes?: string | null

  @IsQuestionPoints()
  points: number = 1

  @IsQuestionTags()
  tags: string[] = []

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(Object.values(Difficulty), { message: 'Choose easy, medium or hard.' })
  difficulty: Difficulty = Difficulty.medium

  @IsNullableUuid()
  imageFileId: string | null = null
}

/** Shape validation for PATCH. Omitted properties stay unchanged; nullable fields accept null. */
export class UpdateQuestionDto implements UpdateQuestionRequest {
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(Object.values(QuestionType), { message: 'Choose a valid question type.' })
  type?: QuestionType

  @ValidateIf((_object, value) => value !== undefined)
  @IsQuestionText()
  text?: string

  @IsQuestionOptions()
  options?: QuestionOptionDto[]

  @IsCorrectOptionIds()
  correctOptionIds?: string[]

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  partialCredit?: boolean

  @IsNullableString()
  referenceAnswer?: string | null

  @IsNullableString()
  gradingNotes?: string | null

  @IsQuestionPoints()
  points?: number

  @IsQuestionTags()
  tags?: string[]

  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(Object.values(Difficulty), { message: 'Choose easy, medium or hard.' })
  difficulty?: Difficulty

  @IsNullableUuid()
  imageFileId?: string | null
}
