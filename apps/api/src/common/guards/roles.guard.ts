import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { PlatformRole, AuthenticatedUser } from '../interfaces/authenticated-user.interface';
import { ROLE_KEYS } from '../decorators/roles.decorators';

interface AuthenticatedRequest {
  user?: AuthenticatedUser
}
// method-level @Roles() overrides class-level @Roles().
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) { }

  canActivate(context: ExecutionContext): boolean {
    // <> generics concepts :
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) // checking the user first in case the roles guard run before the auth
      throw new UnauthorizedException('Authentication required');
    // getALLandOverride The difference is that get() reads metadata from one specific target, while getAllAndOverride() searches multiple targets in priority order.
    const required_roles = this.reflector.getAllAndOverride<PlatformRole[]>(ROLE_KEYS, [context.getHandler(), context.getClass()]);
    if (!required_roles)
      return true;

    if (!required_roles.includes(user.role))
      throw new ForbiddenException();

    return true;
  }
}
