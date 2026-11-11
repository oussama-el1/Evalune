import {
    CanActivate,
    ExecutionContext,
    Injectable,
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { PlatformRole, AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';
import { ROLE_KEYS } from '../decorators/roles.decorators';
import { Socket } from 'socket.io';
import { WsException } from '@nestjs/websockets';


// method-level @Roles() overrides class-level @Roles().
@Injectable()
export class WsRolesGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean { // <> generics concepts :

        const client = context.switchToWs().getClient<Socket>();

        const user: AuthenticatedUser = client.data.auth;

        if (!user) // checking the user first in case the roles guard run before the auth
            throw new WsException('Authentication required');

        // getALLandOverride The difference is that get() reads metadata from one specific target, while getAllAndOverride() searches multiple targets in priority order.
        const required_roles = this.reflector.getAllAndOverride<PlatformRole[]>(ROLE_KEYS, [context.getHandler(), context.getClass()]);
        if (!required_roles)
            return true;

        if (!required_roles.includes(user.role))
            throw new WsException('Insufficient permissions');

        return true;
    }
}
