import { ExamStatus, ExamType, TeacherExamSort, type TeacherExamListQuery } from '@evalune/contracts'
import { Transform, Type } from 'class-transformer'
import { IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator'

const MAX_PAGE = 1_000_000
const MAX_PAGE_SIZE = 100

export class TeacherExamListQueryDto implements TeacherExamListQuery {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  @Matches(/^[^\x00]*$/, { message: 'Search must not contain a NUL character.' })
  q?: string

  @IsOptional()
  @IsEnum(ExamStatus)
  status?: ExamStatus

  @IsOptional()
  @IsEnum(ExamType)
  type?: ExamType

  @IsOptional()
  @IsEnum(TeacherExamSort)
  sort: TeacherExamSort = TeacherExamSort.newest

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  page = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize = 25
}
