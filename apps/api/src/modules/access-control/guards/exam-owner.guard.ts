import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ExamsService } from "../../exams/exams.service";
import type { Request } from 'express'
import { AppError } from "../../../common/errors/app-error";
import { PrismaService } from "../../../prisma/prisma.service";
import { isUUID } from 'class-validator'
import { organizationSuspended } from '../../organizations/organization-errors'

const examNotFound = () => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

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
            throw examNotFound()

        if (auth.role === 'teacher' && exam.ownerId !== auth.userId)
            throw examNotFound()

        const isWrite = ['PUT', 'POST', 'PATCH', 'DELETE'].includes(req.method)

        if (isWrite && auth.role !== 'teacher')
            throw examNotFound()

        if (auth.role === 'student')
        {
            if (exam.status === 'draft') // exam is still being prepared by the teacher
                throw examNotFound()

            const inv = await this.prisma.examInvitation.findFirst({ where: { examId, userId: auth.userId }, select: { id : true, status: true } })
            if (!inv || ['revoked' , 'denied'].includes(inv.status))
                throw examNotFound()
            req.examInvitation = inv
        }
        if (auth.role === 'teacher')
        {
            const membership = await this.prisma.membership.findFirst({
                where : {
                    organizationId : exam.organizationId,
                    userId: auth.userId,
                    organization : {deletedAt : null}
                },
                select: { organization: { select: { status: true } } },
            })

            if (!membership)
                throw examNotFound()

            if (isWrite && membership.organization.status === 'suspended')
                throw organizationSuspended()
        }

        req.exam = exam;
        return true;
    }
}
