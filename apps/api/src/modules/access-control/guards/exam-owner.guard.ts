import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ExamsService } from "../../exams/exams.service";
import type { Request } from 'express'
import { AppError } from "../../../common/errors/app-error";








@Injectable()
export class ExamOwnerGuard implements CanActivate
{
    constructor (private readonly examService : ExamsService){}
    async canActivate(context: ExecutionContext): Promise<boolean>
    {
        const req = context.switchToHttp().getRequest<Request>();
        if (!req.auth)
            throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'Sign in to continue.');
        const auth = req.auth;
        const examId = req.params?.['examId']
        if (!examId || typeof examId !== 'string')
            throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Missing exam ID parameter.')

        const exam = await this.examService.getAccessInfo(examId)
        if (!exam || exam.ownerId !== auth.userId)
               throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'exam not found.')
        req.exam = exam;

        return true;
    }
}
