import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'

/*
 * Every error the organizations module throws, in one place, so the same case always gets the same
 * code and message. Codes are listed in packages/contracts/src/errors.ts.
 */

export const organizationNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Organization not found.')

export const organizationSuspended = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'ORGANIZATION_SUSPENDED', 'This organization is suspended, so it cannot be changed.')

export const invitationNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Invitation not found.')

export const invitationExpired = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'INVITATION_EXPIRED', 'This invitation has expired. Ask the Owner to send a new one.')

export const alreadyMember = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'ALREADY_MEMBER', 'You are already a member of this organization.')

export const emailNotVerified = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'EMAIL_NOT_VERIFIED', 'Confirm your email address first.')

export const teacherAccountRequired = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'TEACHER_ACCOUNT_REQUIRED', 'Only teacher accounts can join an organization.')

export const accountNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Account not found.')

export const noLongerOwner = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You are no longer the Owner of this organization.')

export const invalidTransferTarget = (reason: string): AppError =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Some fields are invalid.', {
    fieldErrors: { membershipId: [reason] },
  })
