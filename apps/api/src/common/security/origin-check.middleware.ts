import { HttpStatus } from '@nestjs/common'
import type { RequestHandler } from 'express'
import { AppError } from '../errors/app-error'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF check — only allow requests from the same origin (scheme + host + port) as the app itself.
 */
export function originCheck(appUrl: string): RequestHandler {
  const allowedOrigin = new URL(appUrl).origin
  return (req, _res, next) => {
    const origin = req.headers.origin
    if (SAFE_METHODS.has(req.method) || origin === undefined || origin === allowedOrigin) return next()
    next(new AppError(HttpStatus.FORBIDDEN, 'ORIGIN_NOT_ALLOWED', 'Requests from this site are not allowed.'))
  }
}
