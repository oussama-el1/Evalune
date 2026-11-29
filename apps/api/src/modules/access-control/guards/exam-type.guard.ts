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
import { PrismaService } from '../../../prisma/prisma.service'



@Injectable()
export class ExamTypeGuard implements CanActivate {

  constructor(
    private readonly reflector: Reflector,
    private readonly examsService: ExamsService,
    private readonly prisma: PrismaService
  ) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {

    const requiredTypes = this.reflector.getAllAndOverride<ExamType[]>(EXAM_TYPES_KEY, [context.getHandler(), context.getClass()],)

    if (!requiredTypes || requiredTypes.length === 0)
         return true

    
    const req = context.switchToHttp().getRequest<Request>()
    
    // 2. Reuse req.exam if ExamOwnerGuard ran first (avoids an extra DB query!)
    let exam
    
    if (!req.exam)
    {
        let prismaAttempt : {exam : {id : string , type : ExamType}} | null = null;

        let prismaExam : ExamAccessInfo | null = null;

        const examId = {id : req.params?.['examId'] , type : 'examId'}   
        const attemptId = {id : req.params?.['attemptId']   , type : 'attemptId'}
        
        const ids = [examId, attemptId].filter((item) => typeof item.id === 'string' && isUUID(item.id))
      
        if (ids.length === 0)  throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Missing or invalid exam or attempt ID.')
      
        const idToUse = ids[0] // Use the first valid ID found (examId preferred over attemptId)

        if (idToUse.type === 'examId')
            prismaExam = await this.examsService.getAccessInfo(idToUse.id as string)
        else if (idToUse.type === 'attemptId') 
            prismaAttempt = await this.prisma.attempt.findFirst({ where: { id: idToUse.id as string , studentId : req.auth?.userId }, select: { exam: {select: { id: true, type: true } } } })
        
        if (!prismaExam && !prismaAttempt)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

        exam = prismaExam ?? prismaAttempt!.exam ?? null



      if (!exam || exam.type === undefined)  throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

    }
    else
       { exam = req.exam ; req.exam = exam } // Reuse the exam object for downstream guards/controllers
    
    // 3. Verify the exam typeHover
    if (!requiredTypes.includes(exam?.type))
    {
        const allowed =  requiredTypes.length === 1 ? requiredTypes[0] : requiredTypes.join(', ')   
        throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', `This endpoint is only available for ${allowed} exams.`,)
    }

    return true
  }

}