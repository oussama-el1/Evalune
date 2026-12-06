import { IsOptional, IsUUID } from 'class-validator'

/** `?organizationId=`: limits a teacher's cross-exam list to one of their organizations. */
export class OrganizationScopeDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string
}
