import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export function IsNameField(): PropertyDecorator {
  return applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    IsString({ message: 'Enter your full name.' }),
    IsNotEmpty({ message: 'Enter your full name.' }),
    MaxLength(100, { message: 'Use 100 characters at most.' }),
  )
}
