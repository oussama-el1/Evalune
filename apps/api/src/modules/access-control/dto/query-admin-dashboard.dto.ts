import type { AdminDashboardRange } from '@evalune/contracts'
import { IsIn, IsOptional } from 'class-validator'

const DASHBOARD_RANGES : AdminDashboardRange[] = ['7d', '30d', '6m']

export class QueryAdminDashboardDto
{
  @IsOptional()
  @IsIn(DASHBOARD_RANGES)
  range: AdminDashboardRange = '30d'
}
