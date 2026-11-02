import {
    CanActivate,
    ExecutionContext,
    Injectable,
    UnauthorizedException,
    ForbiddenException,
    BadRequestException
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { AuthenticatedUser, MembershipRole } from '../interfaces/authenticated-user.interface'
import { OrganizationRoles, ORGANIZATION_ROLES_KEY } from '../decorators/organization-roles.decorator'
import { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';



@Injectable()
export class OrganizationRolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
        if (!req.user)
            throw new UnauthorizedException('Authentication required');

        const user = req.user;
        const targeted_organ = req.params?.['organizationId'];
        if (!targeted_organ)
            throw new BadRequestException('Organization ID is required');
        const membership = user.memberships.find((membership) => membership.organizationId === targeted_organ);
        if (!membership)
            throw new ForbiddenException('You are not a member of this organization');

        const required_roles = this.reflector.getAllAndOverride<MembershipRole[]>(ORGANIZATION_ROLES_KEY, [context.getHandler(), context.getClass()])
        if (!required_roles)
            return true;
        if (!required_roles.includes(membership.role))
            throw new ForbiddenException('Insufficient organization permissions');
        return true;
    }


}
