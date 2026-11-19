import type { ExamStatus, ExamType } from '@evalune/contracts'
import { Transform, Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'
const EXAM_STATUSES: ExamStatus[] = [
  'draft',
  'published',
  'open',
  'closed',
  'in_review',
  'results_published',
  'cancelled',
]
const EXAM_TYPES: ExamType[] = ['remote', 'on_site']

export class QueryAdminExamsDto
{
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString()
    @MaxLength(100)
    q ?: string

     @IsOptional()
    @IsIn(EXAM_STATUSES)
    status ?: ExamStatus

    @IsOptional()
    @IsIn(EXAM_TYPES)
    type ?: ExamType


     @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page = 1

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Max(100)
    pageSize = 25

}
