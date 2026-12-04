import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Socket } from "socket.io";

import { WsException } from "@nestjs/websockets";
import type { MembershipRole } from "@evalune/contracts";
import { ORGANIZATION_ROLES_KEY } from "../decorators/organization-roles.decorator";
import { AuthContext } from "../auth-context";
import { OrganizationsService } from "../../organizations/organizations.service";
import { isUUID } from "class-validator";








@Injectable()
export class WsOrganizationRolesGuard implements CanActivate
{
    constructor(private reflector : Reflector , private organservice:OrganizationsService){}

    async canActivate(context : ExecutionContext) : Promise<boolean>
    {
        const client = context.switchToWs().getClient<Socket>();
        const user : AuthContext = client.data.auth;

        if (!user)
            throw new WsException('Authentication required');

        const targeted_organ = client.data.organizationId;
        if (!targeted_organ || !isUUID(targeted_organ) )
            throw new WsException('Organization ID is required');

         const organization = await this.organservice.listForUser(user.userId);

                const membership = organization.find((memb) => memb.id === targeted_organ)
                if (!membership)
                    throw new WsException('Organization not found.');

        const required_roles = this.reflector.getAllAndOverride<MembershipRole[]>(ORGANIZATION_ROLES_KEY , [context.getHandler() , context.getClass()]);
        if (!required_roles)
            return true;
        if (!required_roles.includes(membership.role))
            throw new WsException('Insufficient organization permissions');
        return true;

    }
}
