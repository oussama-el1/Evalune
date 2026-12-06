import { ExamType, type CreateDraftExamRequest } from '@evalune/contracts'
import { Transform } from 'class-transformer'
import { IsEnum, IsNotEmpty, IsOptional, IsString, ValidateIf } from 'class-validator'

export class CreateDraftExamDto implements CreateDraftExamRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Title must be a string.' })
  @IsNotEmpty({ message: 'Title is required.' })
  title!: string

  @IsOptional()
  @IsString({ message: 'Description must be a string or null.' })
  description?: string | null

  @IsOptional()
  @IsString({ message: 'Group must be a string or null.' })
  group?: string | null

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(ExamType, { message: 'Type must be remote or on_site.' })
  type?: ExamType
}
