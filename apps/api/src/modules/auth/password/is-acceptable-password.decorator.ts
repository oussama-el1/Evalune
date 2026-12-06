import { applyDecorators } from '@nestjs/common'
import { IsString, ValidateBy } from 'class-validator'
import { PasswordPolicy, hasAcceptableLength, isCommonPassword } from './password-policy'

/**
 * Custom decorator to check new Passwords
 */
export function IsAcceptablePassword(): PropertyDecorator {
  return applyDecorators(
    IsString({ message: 'Enter a password.' }),
    ValidateBy({
      name: 'passwordLength',
      validator: {
        validate: (value) => typeof value !== 'string' || hasAcceptableLength(value),
        defaultMessage: () =>
          `Use between ${PasswordPolicy.minLength} and ${PasswordPolicy.maxLength} characters.`,
      },
    }),
    ValidateBy({
      name: 'notCommonPassword',
      validator: {
        validate: (value) => typeof value !== 'string' || !isCommonPassword(value),
        defaultMessage: () => 'This password is too common. Choose another one.',
      },
    }),
  )
}
