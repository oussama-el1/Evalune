import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ExamsService } from "../../exams/exams.service";
import type { Request } from 'express'
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { isUUID } from 'class-validator'






@Injectable()
export class ExamOwnerGuard implements CanActivate
{
    constructor (private readonly examService : ExamsService , private readonly prisma : PrismaService){}
    async canActivate(context: ExecutionContext): Promise<boolean>
    {
        const req = context.switchToHttp().getRequest<Request>();
        if (!req.auth)
            throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'Sign in to continue.');

        const auth = req.auth;

        const examId = req.params?.['examId']
        if (!examId || typeof examId !== 'string' || !isUUID(examId))
        {
            if (!isUUID(req.auth?.userId))
                throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')
            throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Missing exam ID parameter.')
        }

        const exam = await this.examService.getAccessInfo(examId)
        if (!exam)
            throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'exam not found.')

        if (auth.role === 'teacher' && exam.ownerId !== auth.userId)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.');

        const isWrite = ['PUT', 'POST', 'PATCH', 'DELETE'].includes(req.method)

        if  (isWrite &&  auth.role !== 'teacher')
            throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'exam not found.')

        if (auth.role === 'student')
        {
            if (exam.status === 'draft') // exam is still being prepared by the teacher
                throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'exam not found.')

            const inv = await this.prisma.examInvitation.findFirst({ where: { examId, userId: auth.userId } })
            if (!inv || ['revoked' , 'denied'].includes(inv.status))
                throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You are not invited to this exam.')
        }
        if (auth.role === 'teacher')
        {
            const membership = await this.prisma.membership.findFirst({
                where : {
                    organizationId : exam.organizationId,
                    userId: auth.userId,
                    organization : {deletedAt : null}
                },
                select : {userId : true}
            })

            if (!membership)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
        }

        req.exam = exam;
        return true;
    }
}
