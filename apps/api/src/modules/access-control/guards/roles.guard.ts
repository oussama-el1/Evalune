import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpStatus,
} from '@nestjs/common'

import { Reflector } from '@nestjs/core'
import { PlatformRole, AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface';

import { ROLE_KEYS } from '../decorators/roles.decorators';
import { AppError } from '../../../common/errors/app-error';

interface AuthenticatedRequest {
  auth?: AuthenticatedUser
}
// method-level @Roles() overrides class-level @Roles().
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) { }

  canActivate(context: ExecutionContext): boolean {
    // <> generics concepts :
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.auth;
    if (!user) // checking the user first in case the roles guard run before the auth
      throw new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED' , 'You re not authenticated.');
    // getALLandOverride The difference is that get() reads metadata from one specific target, while getAllAndOverride() searches multiple targets in priority order.
    const required_roles = this.reflector.getAllAndOverride<PlatformRole[]>(ROLE_KEYS, [context.getHandler(), context.getClass()]);
    if (!required_roles)
      return true;

    if (!required_roles.includes(user.role))
      throw new AppError(HttpStatus.FORBIDDEN , 'FORBIDDEN' , 'You re not authorized.');

    return true;
  }
}
