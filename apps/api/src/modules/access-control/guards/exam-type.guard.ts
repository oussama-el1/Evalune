import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common'
import { ModuleRef, Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { isUUID } from 'class-validator'
import type { ExamType } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { ExamAccessInfo, ExamsService } from '../../exams/exams.service'
import { EXAM_TYPES_KEY } from '../decorators/exam-types.decorator'
import { PrismaService } from '../../../prisma/prisma.service'
import { ExamSessionsService } from '../../exam-sessions/exam-sessions.service'



@Injectable()
export class ExamTypeGuard implements CanActivate {

constructor(
    private readonly reflector: Reflector,
    private readonly examsService: ExamsService,
    private readonly moduleRef: ModuleRef
) {}

private examSessions(): ExamSessionsService
{
    return this.moduleRef.get(ExamSessionsService, {strict : false})
}
    async canActivate(context: ExecutionContext): Promise<boolean>
    {

      const requiredTypes = this.reflector.getAllAndOverride<ExamType[]>(EXAM_TYPES_KEY, [context.getHandler(), context.getClass()],)

      if (!requiredTypes || requiredTypes.length === 0)
          return true

      const req = context.switchToHttp().getRequest<Request>()

      let exam

      if (!req.exam)
      {
          let prismaExam : ExamAccessInfo | null = null;

          const examId = {id : req.params?.['examId'] , type : 'examId'}
          const attemptId = {id : req.params?.['attemptId'] , type : 'attemptId'}

          const ids = [examId, attemptId].filter((item) => typeof item.id === 'string' && isUUID(item.id))

          if (ids.length === 0)
              throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')

          const idToUse = ids[0]

          if (idToUse.type === 'examId')
              prismaExam = await this.examsService.getAccessInfo(idToUse.id as string)

          else if (idToUse.type === 'attemptId')
          {
              if (!req.auth)
                  throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.') 

              const attempt = await this.examSessions().getAttemptAccess(idToUse.id as string)

              if (!attempt || attempt.studentId !== req.auth.userId)
                  throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')

              prismaExam = await this.examsService.getAccessInfo(attempt.examId)
          }

          if (!prismaExam)
              throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

          exam = prismaExam
      }
      else
          {exam = req.exam}

      if (!requiredTypes.includes(exam.type))
      {
          const allowed = requiredTypes.length === 1 ? requiredTypes[0] : requiredTypes.join(', ')

          throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `This endpoint is only available for ${allowed} exams.`,)
      }

    return true
}

}