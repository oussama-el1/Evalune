import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsEmail, MaxLength } from 'class-validator'
import { normalizeEmail } from '../../users/email'

export function IsEmailField(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value)),
    IsEmail({}, { message: 'Enter a valid email address.' }),
    MaxLength(254),
  )
}
