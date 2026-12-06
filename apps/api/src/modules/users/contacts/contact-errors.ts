import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../../common/errors/app-error'

/*
 * Every error the contacts feature throws.
 */

export const userNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'This person cannot be added as a contact.')

export const contactExists = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'CONTACT_EXISTS', 'You are already contacts.')

export const contactRequestExists = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'CONTACT_REQUEST_EXISTS', 'You already sent this person a request.')

export const contactRequestIncoming = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'CONTACT_REQUEST_INCOMING', 'This person already sent you a request. Accept it instead.')

export const contactNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'CONTACT_NOT_FOUND', 'This person is not one of your contacts.')

export const contactNotInvitable = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'CONTACT_NOT_FOUND', 'One of these people is no longer your contact or cannot be invited here. Reload the list.')

export const contactRequestNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'CONTACT_REQUEST_NOT_FOUND', 'There is no pending request with this person.')

export const cannotAddYourself = (): AppError =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { userId: ['You cannot add yourself as a contact.'] },
  })

export const invalidContactUserId = (): AppError =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { contactUserId: ['This is not a valid user id.'] },
  })
