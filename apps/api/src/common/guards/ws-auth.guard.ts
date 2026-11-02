import { CanActivate, ExecutionContext, Injectable   } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY } from "../decorators/public.decorator";
import { WsException } from "@nestjs/websockets";
import { Socket } from "socket.io";



@Injectable()
export class WsAuthGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean
    {
    const isPublic = this.reflector.getAllAndOverride<boolean>(
        IS_PUBLIC_KEY,
        [context.getHandler(), context.getClass()],
    );

    if (isPublic)
        return true;

    const client = context.switchToWs().getClient<Socket>();

    if (!client.data.user)
    throw new WsException('Authentication required');

    return true;
    }

}
