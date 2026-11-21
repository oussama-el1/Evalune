import type { IntegrityCaseStatus } from '@evalune/contracts'
import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator'

const INTEGRITY_CASE_STATUSES: IntegrityCaseStatus[] = ['open', 'resolved']

export class QueryAdminIntegrityCasesDto {
  @IsOptional()
  @IsIn(INTEGRITY_CASE_STATUSES)
  status?: IntegrityCaseStatus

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
