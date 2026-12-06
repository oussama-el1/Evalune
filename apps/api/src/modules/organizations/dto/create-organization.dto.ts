import type { CreateOrganizationRequest } from '@evalune/contracts'
import { IsOrganizationName } from './is-organization-name.decorator'

export class CreateOrganizationDto implements CreateOrganizationRequest {
  @IsOrganizationName()
  name!: string
}
