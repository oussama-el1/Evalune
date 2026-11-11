import {
    CanActivate,
    ExecutionContext,
    Injectable,
    HttpStatus
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { MembershipRole } from '../../../common/interfaces/authenticated-user.interface'
import { AuthenticatedRequest } from '../../../common/interfaces/authenticated-request.interface';
import { ORGANIZATION_ROLES_KEY } from '../decorators/organization-roles.decorator';
import { AppError } from '../../../common/errors/app-error';
import { UsersService } from '../../users/users.service';
import { OrganizationsService } from '../../organizations/organizations.service';



@Injectable()
export class OrganizationRolesGuard implements CanActivate {
    constructor(private reflector: Reflector , private organservice:OrganizationsService) {}

    async canActivate(context: ExecutionContext):  Promise<boolean>{
        const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
        if (!req.auth)
                throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'You re not authenticated.');

        const targeted_organ = req.params?.['organizationId'];
        if (!targeted_organ)
                throw new AppError(HttpStatus.BAD_REQUEST , 'BAD_REQUEST' , 'Missing or invalid required fields.');

        const organization = await this.organservice.listForUser(req.auth.userId);

        const membership = organization.find((memb) => memb.id === targeted_organ)
        if (!membership)
            throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND' , 'You are not a member of this organization');

        const required_roles = this.reflector.getAllAndOverride<MembershipRole[]>(ORGANIZATION_ROLES_KEY, [context.getHandler(), context.getClass()])
        if (!required_roles)
            return true;
        if (!required_roles.includes(membership.role))
            throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN' , 'You re not authorized.');
        return true;
    }


}
