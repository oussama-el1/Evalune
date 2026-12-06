import { HttpStatus } from '@nestjs/common'
import type { ValidationError } from 'class-validator'
import { AppError } from '../errors/app-error'

/**
 * Turns class-validator's error tree into `{ 'field.path': ['message', …] }`.
 * Nested objects and arrays become dotted paths: `options.0.text`.
 */
export function toFieldErrors(errors: ValidationError[], parentPath = ''): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {}
  for (const error of errors) {
    const path = parentPath ? `${parentPath}.${error.property}` : error.property
    if (error.constraints) fieldErrors[path] = Object.values(error.constraints)
    if (error.children?.length) Object.assign(fieldErrors, toFieldErrors(error.children, path))
  }
  return fieldErrors
}

/** create AppError from ValidationErrors by class-validator */
export function validationExceptionFactory(errors: ValidationError[]): AppError {
  return new AppError(
    HttpStatus.UNPROCESSABLE_ENTITY,
    'VALIDATION_FAILED',
    'Some fields are invalid.',
    { fieldErrors: toFieldErrors(errors) },
  )
}
