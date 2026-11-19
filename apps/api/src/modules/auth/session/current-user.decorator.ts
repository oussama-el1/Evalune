import { createParamDecorator, ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import type { AuthContext } from '../../access-control/auth-context'
import type { SessionUser } from './session.types'
import { ExamAccessInfo } from '../../exams/exams.service'

/**
 * custom decorator to get the current user from the request object, which is set by the AuthGuard for non-public routes.
 * @throws Error if used on a route that the AuthGuard did not check (e.g., a @Public() route).
 */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): SessionUser => {
  return { userId: authOf(context).userId }
})

/**
 * custom decorator to get the current auth context (userId, role, status, onboarded) from the request object, which is set by the AuthGuard for non-public routes.
  * @throws Error if used on a route that the AuthGuard did not check (e.g., a @Public() route.).
*/
export const CurrentAuth = createParamDecorator((_data: unknown, context: ExecutionContext): AuthContext => {
  return authOf(context)
})

function authOf(context: ExecutionContext): AuthContext {
  const auth = context.switchToHttp().getRequest<Request>().auth
  if (!auth) throw new Error('@CurrentUser() used on a route the AuthGuard did not check (a @Public() route?).')
  return auth
}

// added by delyassss

export const  CurrentExam  = createParamDecorator((_data : unknown , context : ExecutionContext) : ExamAccessInfo => {
  const exam = context.switchToHttp().getRequest<Request>().exam
  if (!exam) throw new Error('@CurrentExam() used on a route where ExamOwnerGuard did not run.')
    return exam
})
