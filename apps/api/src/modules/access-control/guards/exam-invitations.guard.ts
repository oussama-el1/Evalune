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
import { PrismaService } from '../../../prisma/prisma.service'
import { InvitationsService } from '../../invitations/invitations.service'

@Injectable()
export class ExamInvitationGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService, private readonly moduleRef: ModuleRef) {}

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

    const attempt = request?.attempt ?? await this.prisma.attempt.findUnique({
      where: { id: attemptId, studentId: auth.userId },
      select: { examId: true , status: true , exam: { select: { status: true } } },
    })

    if (!attempt) {
      throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
    }
    request.attempt = { id: attemptId, examId: attempt.examId , status: attempt.status , exam: attempt.exam };
    const invitation = request?.examInvitation ?? await this.invitations().findForStudent(attempt.examId, auth.userId)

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