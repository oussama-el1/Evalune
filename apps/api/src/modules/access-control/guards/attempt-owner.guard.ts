import { Injectable, CanActivate, ExecutionContext, HttpStatus } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { ExamSessionsService } from "../../exam-sessions/exam-sessions.service";
import { ExamsService } from "../../exams/exams.service";

import { AppError } from "../../../common/errors/app-error";
import { isUUID } from "class-validator";






@Injectable()
export class AttemptOwnerGuard implements CanActivate
{
    constructor(
                private readonly moduleRef : ModuleRef,
                private readonly exams : ExamsService
            ) {}
    private examSessions(): ExamSessionsService
    {
        return this.moduleRef.get(ExamSessionsService, {strict : false})
    }
    async canActivate(context : ExecutionContext) : Promise<boolean>
    {
        const req = context.switchToHttp().getRequest();
        if (!req.auth || !isUUID(req.auth.userId))
           throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.',)

        const auth = req.auth;

        if (auth.role !== 'student')
            throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You are not allowed to access this resource.')

        const attemptId = req.params.attemptId;
        if (typeof attemptId !== 'string' || !isUUID(attemptId))
            throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')
        
        const attempt = await this.examSessions().getAttemptAccess(attemptId)
        if (!attempt || attempt.studentId !== auth.userId)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
        
        const exam = await this.exams.getAccessInfo(attempt.examId)
        if (!exam)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

        req.attempt = { id: attempt.id, examId: attempt.examId , status : attempt.status , exam : { status : exam.status } };
        return true;
    }
}
