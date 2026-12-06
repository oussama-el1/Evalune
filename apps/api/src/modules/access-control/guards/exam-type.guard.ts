import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common'
import { ModuleRef, Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { isUUID } from 'class-validator'
import type { ExamType } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { ExamsService } from '../../exams/exams.service'
import { ExamSessionsService } from '../../exam-sessions/exam-sessions.service'
import { EXAM_TYPES_KEY } from '../decorators/exam-types.decorator'

@Injectable()
export class ExamTypeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly exams: ExamsService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<ExamType[]>(EXAM_TYPES_KEY, [context.getHandler(), context.getClass()])
    if (!required?.length) return true

    const request = context.switchToHttp().getRequest<Request>()
    const exam = await this.loadExam(request)
    if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
    if (!required.includes(exam.type)) {
      throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `This endpoint is only available for ${required.join(', ')} exams.`)
    }
    return true
  }

  private examForRoute(request: Request, examId: string) {
    return request.exam?.id === examId ? request.exam : this.exams.getAccessInfo(examId)
  }

  private async loadExam(request: Request) {
    const { examId, attemptId } = request.params ?? {}
    if (typeof examId === 'string' && isUUID(examId)) return this.examForRoute(request, examId)
    if (typeof attemptId !== 'string' || !isUUID(attemptId)) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')
    }
    if (!request.auth) throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.')
    const sessions = this.moduleRef.get(ExamSessionsService, { strict: false })
    const attempt = await sessions.getAttemptAccess(attemptId, request.auth.userId)
    return attempt ? this.examForRoute(request, attempt.examId) : null
  }
}
