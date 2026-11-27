import { createParamDecorator, ExecutionContext } from "@nestjs/common"
import { ExamAccessInfo } from "../exams.service"
import { Request } from 'express'

export const  CurrentExam  = createParamDecorator((_data : unknown , context : ExecutionContext) : ExamAccessInfo => {
  const exam = context.switchToHttp().getRequest<Request>().exam
  if (!exam) throw new Error('@CurrentExam() used on a route where ExamOwnerGuard did not run.')
    return exam
})
