import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Request, RequestHandler } from 'express'
import { SESSION_COOKIE } from '../../auth/session/session.config'

/**
 * Socket authentication helpers, Member 2's exam gateway can reuse them.
 * They apply the same rules as the HTTP AuthGuard to the Socket.IO handshake.
 */

export type SocketRefusal = 'ORIGIN_NOT_ALLOWED' | 'UNAUTHENTICATED' | 'SESSION_EXPIRED' | 'SESSION_REVOKED'

export function refuse(code: SocketRefusal): Error & { data: { code: SocketRefusal } } {
  return Object.assign(new Error(code), { data: { code } })
}

export function onHandshakeOnly(middleware: RequestHandler) {
  return (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void): void => {
    const query = (req as IncomingMessage & { _query?: Record<string, string> })._query
    if (query?.sid !== undefined) return next()
    middleware(req as Request, res as never, next)
  }
}

export function isAllowedOrigin(origin: string | undefined, appOrigin: string): boolean {
  return origin === undefined || origin === appOrigin
}

export function hasSessionCookie(req: IncomingMessage): boolean {
  return (req.headers.cookie ?? '').split(';').some((cookie) => cookie.trim().startsWith(`${SESSION_COOKIE}=`))
}
