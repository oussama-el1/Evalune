import type { UpdateOrganizationRequest } from '@evalune/contracts'
import { IsOrganizationName } from './is-organization-name.decorator'

export class UpdateOrganizationDto implements UpdateOrganizationRequest {
  @IsOrganizationName()
  name!: string
}
