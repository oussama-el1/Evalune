import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ExamsService } from "../../exams/exams.service";
import type { Request } from 'express'
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { OrganizationsService } from "../../organizations/organizations.service";
import { isUUID } from 'class-validator'






@Injectable()
export class ExamOwnerGuard implements CanActivate
{
    constructor (private readonly examService : ExamsService , private readonly prisma : PrismaService , private readonly organizations : OrganizationsService){}
    async canActivate(context: ExecutionContext): Promise<boolean>
    {
        const req = context.switchToHttp().getRequest<Request>();
        if (!req.auth)
            throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'Sign in to continue.');
        const auth = req.auth;
        const examId = req.params?.['examId']
        if (!examId || typeof examId !== 'string' || !isUUID(examId))
            throw new AppError(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', 'Missing exam ID parameter.')

        const exam = await this.examService.getAccessInfo(examId)
        if (!exam)
            throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

        if (auth.role === 'teacher' && exam.ownerId !== auth.userId)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.');

        if (auth.role === 'teacher')
        {
            const membership = await this.organizations.getMembership(exam.organizationId, auth.userId)
            if (!membership)
                throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.');
        }
        const isWrite = ['PUT', 'POST', 'PATCH', 'DELETE'].includes(req.method)

        if  (isWrite &&  auth.role !== 'teacher')
            throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

        if (isWrite)
            await this.organizations.requireWritable(exam.organizationId)

        if (auth.role === 'student')
        {
            if (exam.status === 'draft')
                throw new  AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

            const inv = await this.prisma.examInvitation.findFirst({ where: { examId, userId: auth.userId } })
            if (!inv || ['revoked' , 'denied'].includes(inv.status))
                throw new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'You are not invited to this exam.')
        }
        req.exam = exam;
        return true;
    }
}
