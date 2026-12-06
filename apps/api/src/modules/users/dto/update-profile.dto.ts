import type { UpdateProfileRequest } from '@evalune/contracts'
import { IsNameField } from '../../auth/dto/is-name-field.decorator'

export class UpdateProfileDto implements UpdateProfileRequest {
  @IsNameField()
  name!: string
}
