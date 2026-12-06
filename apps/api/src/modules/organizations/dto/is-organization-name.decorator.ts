import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsString, Length } from 'class-validator'
import { OrganizationNamePolicy } from '../organization-rules'

const { minLength, maxLength } = OrganizationNamePolicy
const NAME_LENGTH_MESSAGE = `Use ${minLength} to ${maxLength} characters.`

export function IsOrganizationName(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    IsString({ message: 'Enter a name for the organization.' }),
    Length(minLength, maxLength, { message: NAME_LENGTH_MESSAGE }),
  )
}
