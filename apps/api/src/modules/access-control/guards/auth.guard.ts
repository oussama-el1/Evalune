import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request, Response } from 'express'
import { AppError } from '../../../common/errors/app-error'
import { SESSION_COOKIE } from '../../auth/session/session.config'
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

    const sessionUser = await this.sessions.getSessionUser(req, res)
    if (!sessionUser) {
      throw hasSessionCookie(req)
        ? new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_EXPIRED', 'Your session has expired. Sign in again.')
        : new AppError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in to continue.')
    }

    const profile = await this.users.getAccessProfile(sessionUser.userId)
    if (!profile || profile.deleted || profile.status === 'suspended') {
      await this.sessions.end(req, res)
      throw new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_REVOKED', 'You have been signed out.')
    }

    req.auth = { userId: sessionUser.userId, ...profile }
    return true
  }
}

function hasSessionCookie(req: Request): boolean {
  return (req.headers.cookie ?? '').split(';').some((cookie) => cookie.trim().startsWith(`${SESSION_COOKIE}=`))
}
