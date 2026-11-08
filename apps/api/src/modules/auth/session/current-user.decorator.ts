import { createParamDecorator, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import type { SessionUser } from './session.types'

/**
 * custom decorator to get the current user from the request object, which is set by the AuthGuard for non-public routes.
 * @throws Error if used on a route that the AuthGuard did not check (e.g., a @Public() route).
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): SessionUser => {
  const auth = context.switchToHttp().getRequest<Request>().auth
  if (!auth) throw new Error('@CurrentUser() used on a route the AuthGuard did not check (a @Public() route?).')
  return { userId: auth.userId }
})
