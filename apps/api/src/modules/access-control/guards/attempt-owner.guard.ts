import { Injectable, CanActivate, ExecutionContext, HttpStatus } from "@nestjs/common";
import { PrismaService } from "../../../prisma/prisma.service";

import { AppError } from "../../../common/errors/app-error";
import { isUUID } from "class-validator";






@Injectable()
export class AttemptOwnerGuard implements CanActivate
{
    constructor(private readonly prisma: PrismaService ) {}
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
        
        const attempt = await this.prisma.attempt.findUnique({ where: { id: attemptId  , studentId: auth.userId } , select: { id: true, examId: true, studentId: true , status: true , exam: { select: { status: true } } } });
        if (!attempt || attempt.studentId !== auth.userId)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
        req.attempt = { id: attempt.id, examId: attempt.examId , status : attempt.status , exam: attempt.exam };
        return true;
    }
}
