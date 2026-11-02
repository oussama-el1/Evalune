import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Socket } from "socket.io";
import { AuthenticatedUser } from "../interfaces/authenticated-user.interface";
import { WsException } from "@nestjs/websockets";
import { MembershipRole } from "../interfaces/authenticated-user.interface";
import { ORGANIZATION_ROLES_KEY } from "../decorators/organization-roles.decorator";








@Injectable()
export class WsOrganizationRolesGuard implements CanActivate
{
    constructor(private reflector : Reflector){}

    canActivate(context : ExecutionContext) : boolean
    {
        const client = context.switchToWs().getClient<Socket>();
        const user : AuthenticatedUser = client.data.user;

        if (!user)
            throw new WsException('Authentication required');

        const targeted_organ = client.data.organizationId;
        if (!targeted_organ)
            throw new WsException('Organization ID is required');

        const membership = user.memberships.find((m) => m.organizationId === targeted_organ);
        if (!membership)
            throw new WsException('You are not a member of this organization');

        const required_roles = this.reflector.getAllAndOverride<MembershipRole[]>(ORGANIZATION_ROLES_KEY , [context.getHandler() , context.getClass()]);
        if (!required_roles)
            return true;
        if (!required_roles.includes(membership.role))
            throw new WsException('Insufficient organization permissions');
        return true;

    }
}
