// apps/api/src/modules/access-control/guards/exam-invitation.guard.ts
import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common'
import { isUUID } from 'class-validator'
import type { Request } from 'express'
import { ModuleRef } from '@nestjs/core'
import { AppError } from '../../../common/errors/app-error'
import { ExamSessionsService } from '../../exam-sessions/exam-sessions.service'
import { ExamsService } from '../../exams/exams.service'
import { InvitationsService } from '../../invitations/invitations.service'

@Injectable()
export class ExamInvitationGuard implements CanActivate {
  constructor(private readonly exams: ExamsService, private readonly moduleRef: ModuleRef) {}

  // InvitationsModule imports this module, so the service is looked up at request time (no import cycle).
  private invitations(): InvitationsService {
    return this.moduleRef.get(InvitationsService, { strict: false })
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>()
    const auth = request.auth

    if (!auth) {
      throw new AppError(
        HttpStatus.UNAUTHORIZED,
        'UNAUTHENTICATED',
        'Sign in to continue.',
      )
    }

    if (auth.role !== 'student') {
      throw new AppError(
        HttpStatus.FORBIDDEN,
        'FORBIDDEN',
        'Only students can access this resource',
      )
    }

    const attemptId = request.params.attemptId
    if (typeof attemptId !== 'string' || !isUUID(attemptId)) {
      throw new AppError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'VALIDATION_FAILED',
        'Invalid attempt ID.',
      )
    }

    // AttemptOwnerGuard has already loaded this context on the integrity routes.
    if (request.attempt?.id !== attemptId || !request.attempt.exam?.status) {
      const sessions = this.moduleRef.get(ExamSessionsService, { strict: false })
      const attempt = await sessions.getAttemptAccess(attemptId, auth.userId)
      if (!attempt) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')

      const exam = await this.exams.getAccessInfo(attempt.examId)
      if (!exam)
        throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')

      request.attempt = { id: attempt.id, examId: attempt.examId, status: attempt.status, exam: { status: exam.status } }
    }

    const examId = request.params.examId
    if (examId !== undefined && (typeof examId !== 'string' || !isUUID(examId))) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid exam ID.')
    }
    if (examId !== undefined && request.attempt.examId !== examId) {
      throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    }
    const invitation = await this.invitations().findForStudent(request.attempt.examId, auth.userId)
    request.examInvitation = invitation ?? undefined

    switch (invitation?.status) {
      case 'invited':
      case 'opened':
      case 'joined':
        return true

      case 'revoked':
        throw new AppError(
          HttpStatus.CONFLICT,
          'INVITATION_REVOKED',
          'Your invitation to this exam was revoked.',
        )

      case 'denied':
        throw new AppError(
          HttpStatus.CONFLICT,
          'REQUEST_DENIED',
          'Your request to join this exam was denied.',
        )

      case 'pending_approval':
        throw new AppError(
          HttpStatus.CONFLICT,
          'CONFLICT',
          'Your teacher still needs to approve your request.',
        )

      default:
        throw new AppError(
          HttpStatus.FORBIDDEN,
          'NOT_INVITED',
          'You do not have an invitation linked to this exam.',
        )
    }
  }
}
