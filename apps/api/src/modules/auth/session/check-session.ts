import type { Request, Response } from 'express'
import type { SignedOutReason } from '@evalune/contracts'
import type { AuthContext } from '../../access-control/auth-context'
import type { UsersService } from '../../users/users.service'
import { SESSION_COOKIE } from './session.config'
import type { SessionService } from './session.service'

export type SessionCheck = { auth: AuthContext } | { signedOut: SignedOutReason }

/** Who sent this request: a signed-in user, or why nobody is signed in. Ends the session of a suspended or deleted account. */
export async function checkSession(
  req: Request,
  res: Response,
  sessions: SessionService,
  users: UsersService,
): Promise<SessionCheck> {
  if (await sessions.endIfRevoked(req, res)) return { signedOut: 'revoked' }
  const sessionUser = await sessions.getSessionUser(req, res)
  if (!sessionUser) return { signedOut: hasSessionCookie(req) ? 'expired' : 'never' }

  const profile = await users.getAccessProfile(sessionUser.userId)
  if (!profile || profile.deleted || profile.status === 'suspended') {
    await sessions.end(req, res)
    return { signedOut: 'revoked' }
  }

  return { auth: { userId: sessionUser.userId, ...profile } }
}

function hasSessionCookie(req: Request): boolean {
  return (req.headers.cookie ?? '').split(';').some((cookie) => cookie.trim().startsWith(`${SESSION_COOKIE}=`))
}
