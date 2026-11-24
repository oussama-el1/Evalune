import {
    CanActivate,
    ExecutionContext,
    Injectable,
    HttpStatus
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { ORGANIZATION_ROLES_KEY } from '../decorators/organization-roles.decorator';
import { AppError } from '../../../common/errors/app-error';
import { OrganizationsService } from '../../organizations/organizations.service';
import type { Request } from 'express'
import type { MembershipRole } from '@evalune/contracts'
import { isUUID } from 'class-validator';


@Injectable()
export class OrganizationRolesGuard implements CanActivate {
    constructor(private reflector: Reflector , private organservice:OrganizationsService) {}

    async canActivate(context: ExecutionContext):  Promise<boolean>{
        const req = context.switchToHttp().getRequest<Request>();
        if (!req.auth)
                throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'Sign in to continue.');

        const targeted_organ = req.params?.['organizationId'];
        if (!targeted_organ || !isUUID(targeted_organ))
        {
            if (!isUUID(req.auth?.userId))
                throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, 'VALIDATION_FAILED', 'Invalid ID format.')
            throw new AppError(HttpStatus.BAD_REQUEST , 'BAD_REQUEST' , 'Missing or invalid required fields.');
        }

        const organization = await this.organservice.listForUser(req.auth.userId);

        const membership = organization.find((memb) => memb.id === targeted_organ)
        if (!membership)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND' , 'Organization not found.');

        const required_roles = this.reflector.getAllAndOverride<MembershipRole[]>(ORGANIZATION_ROLES_KEY, [context.getHandler(), context.getClass()])
        if (!required_roles)
            return true;
        if (!required_roles.includes(membership.role))
            throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN' , "You don't have permission to access this resource.");
        return true;
    }


}
