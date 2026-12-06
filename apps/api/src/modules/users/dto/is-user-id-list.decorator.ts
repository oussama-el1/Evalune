import { applyDecorators } from '@nestjs/common'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from 'class-validator'

const EMPTY = 'Choose at least one person.'
const INVALID = 'One of these people is not valid. Reload the list.'

export function IsUserIdList(max: number): PropertyDecorator {
  return applyDecorators(
    IsArray({ message: EMPTY }),
    ArrayMinSize(1, { message: EMPTY }),
    ArrayMaxSize(max, { message: `Choose ${max} people at most at a time.` }),
    IsUUID('all', { each: true, message: INVALID }),
  )
}
