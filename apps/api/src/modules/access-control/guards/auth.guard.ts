import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request, Response } from 'express'
import type { SignedOutReason } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { checkSession } from '../../auth/session/check-session'
import { SessionService } from '../../auth/session/session.service'
import { UsersService } from '../../users/users.service'
import { IS_PUBLIC_KEY } from '../decorators/public.decorator'

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) return true
    if (context.getType() !== 'http') return false

    const http = context.switchToHttp()
    const req = http.getRequest<Request>()
    const res = http.getResponse<Response>()

    const check = await checkSession(req, res, this.sessions, this.users)
    if ('signedOut' in check) throw signedOutError(check.signedOut)

    req.auth = check.auth
    return true
  }
}

function signedOutError(reason: SignedOutReason): AppError {
  if (reason === 'expired') return new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_EXPIRED', 'Your session has expired. Sign in again.')
  if (reason === 'revoked') return new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_REVOKED', 'You have been signed out.')
  return new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.')
}
