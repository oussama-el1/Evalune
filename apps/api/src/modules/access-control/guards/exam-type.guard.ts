import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request } from 'express'
import { isUUID } from 'class-validator'
import type { ExamType } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { ExamAccessInfo, ExamsService } from '../../exams/exams.service'
import { EXAM_TYPES_KEY } from '../decorators/exam-types.decorator'




@Injectable()
export class ExamTypeGuard implements CanActivate {

  constructor(
    private readonly reflector: Reflector,
    private readonly examsService: ExamsService,
  ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {

    const requiredTypes = this.reflector.getAllAndOverride<ExamType[]>(
      EXAM_TYPES_KEY,
      [context.getHandler(), context.getClass()],
    )

    if (!requiredTypes || requiredTypes.length === 0)
         return true

    
    const req = context.switchToHttp().getRequest<Request>()
    
    // 2. Reuse req.exam if ExamOwnerGuard ran first (avoids an extra DB query!)
    let exam : ExamAccessInfo | null = req.exam!
    
    if (!exam)
    {
      const examId = req.params?.['examId']

      if (!examId || typeof examId !== 'string' || !isUUID(examId)) throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Missing or invalid exam ID.')

        exam = await this.examsService.getAccessInfo(examId)

      if (!exam)  throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

      req.exam = exam
    }

    // 3. Verify the exam type
    if (!requiredTypes.includes(exam.type))
    {
        const allowed =  requiredTypes.length === 1 ? requiredTypes[0] : requiredTypes.join(', ')   
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `This endpoint is only available for ${allowed} exams.`,)
    }

    return true
  }
  
}