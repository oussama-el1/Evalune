import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'

/*
 * Every error the invitations feature throws (codes in packages/contracts/src/errors.ts).
 */

export const examLinkNotFound = (): AppError =>
  new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'This exam link does not work.')

export const emailNotVerified = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'EMAIL_NOT_VERIFIED', 'Confirm your email address before joining an exam.')

export const studentAccountRequired = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'STUDENT_ACCOUNT_REQUIRED', 'Only student accounts can join an exam.')

export const notInvited = (): AppError =>
  new AppError(HttpStatus.FORBIDDEN, 'NOT_INVITED', 'This exam is by invitation only, and your email is not on the list.')

export const joinClosed = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'JOIN_CLOSED', 'This exam can no longer be joined.')

export const invitationRevoked = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'INVITATION_REVOKED', 'Your invitation to this exam was revoked.')

export const requestDenied = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'REQUEST_DENIED', 'The teacher denied your request to join this exam.')

export const attemptAlreadyStarted = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'ATTEMPT_ALREADY_STARTED', 'This exam was already started with a deleted account that used your email.')

export const examFull = (): AppError =>
  new AppError(HttpStatus.CONFLICT, 'EXAM_FULL', 'All places for this exam are taken.')
