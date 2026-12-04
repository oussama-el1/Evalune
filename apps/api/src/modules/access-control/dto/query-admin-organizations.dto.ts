import type { OrganizationStatus } from '@evalune/contracts'
import { Transform, Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'

const ORG_STATUSES : OrganizationStatus[] = ['active', 'suspended']

export class QueryAdminOrganizationsDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string

  @IsOptional()
  @IsIn(ORG_STATUSES)
  status?: OrganizationStatus

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25
}
