import { CanActivate, ExecutionContext, HttpStatus, Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { ExamsService } from "../../exams/exams.service";
import type { Request } from 'express'
import { AppError } from "../../../common/errors/app-error";
import { isUUID } from 'class-validator'
import { OrganizationsService } from '../../organizations/organizations.service'
import { InvitationsService } from '../../invitations/invitations.service'

const examNotFound = () => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')

@Injectable()
export class ExamOwnerGuard implements CanActivate
{
    constructor (
        private readonly examService : ExamsService,
        private readonly organizations : OrganizationsService,
        private readonly moduleRef : ModuleRef,
    ){}

    // InvitationsModule imports this module, so the service is looked up at request time (no import cycle).
    private invitations(): InvitationsService
    {
        return this.moduleRef.get(InvitationsService, { strict: false })
    }
    async canActivate(context: ExecutionContext): Promise<boolean>
    {
        const req = context.switchToHttp().getRequest<Request>();
        if (!req.auth)
            throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'Sign in to continue.');

        const auth = req.auth;

        const examId = req.params?.['examId']
        if (!examId || typeof examId !== 'string' || !isUUID(examId))
            throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')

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

            const inv = await this.invitations().findForStudent(examId, auth.userId)
            if (!inv || ['revoked' , 'denied'].includes(inv.status))
                throw examNotFound()
            if (inv.status === 'pending_approval')
                throw new AppError(HttpStatus.CONFLICT, 'CONFLICT', 'Your teacher still needs to approve your request.')
            req.examInvitation = inv
        }
        if (auth.role === 'teacher')
        {
            const membership = await this.organizations.getMembership(exam.organizationId, auth.userId)
            if (!membership)
                throw examNotFound()

            if (isWrite)
                await this.organizations.requireWritable(exam.organizationId)
        }

        req.exam = exam;
        return true;
    }
}
