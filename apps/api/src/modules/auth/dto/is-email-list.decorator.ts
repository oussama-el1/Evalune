import { applyDecorators } from '@nestjs/common'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsString, MaxLength } from 'class-validator'

const EMPTY = 'Enter at least one email address.'
const INVALID = 'One of these email addresses is not valid.'
const TOO_LONG = 'One of these email addresses is too long.'

export function IsEmailList(max: number): PropertyDecorator {
  return applyDecorators(
    IsArray({ message: EMPTY }),
    ArrayMinSize(1, { message: EMPTY }),
    ArrayMaxSize(max, { message: `Invite ${max} addresses at most at a time.` }),
    IsString({ each: true, message: INVALID }),
    MaxLength(254, { each: true, message: TOO_LONG }),
    IsEmail({}, { each: true, message: INVALID }),
  )
}
