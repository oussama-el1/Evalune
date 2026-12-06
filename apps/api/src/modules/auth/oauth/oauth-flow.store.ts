import { randomBytes } from 'node:crypto'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { CookieOptions, Request, Response } from 'express'
import type { OAuthProvider } from '@evalune/contracts'
import { REDIS_CLIENT, type RedisClient } from '../../../redis/redis.constants'
import { isProduction, sessionCookieOptions } from '../session/session.config'
import type { OAuthFlowSecrets } from './oauth-providers.service'

export const OAUTH_COOKIE = 'evalune.oauth'
const COOKIE_PATH = '/api/v1/auth/oauth'
const FLOW_SECONDS = 10 * 60
const FLOW_ID = /^[A-Za-z0-9_-]{43}$/

const flowKey = (id: string): string => `oauth-flow:${id}`
const confirmKey = (id: string): string => `oauth-confirm:${id}`

export interface OAuthFlow extends OAuthFlowSecrets {
  provider: OAuthProvider
  next: string | null
  // oauth link from profile
  linkUserId: string | null
}

export interface PendingConfirmation {
  provider: OAuthProvider
  providerUserId: string
  userId: string
}

@Injectable()
export class OAuthFlowStore {
  private readonly production: boolean

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: RedisClient,
    config: ConfigService,
  ) {
    this.production = isProduction(config)
  }

  async start(req: Request, res: Response, flow: OAuthFlow): Promise<void> {
    await this.discard(readFlowId(req))

    await this.save(res, flowKey, flow)
  }

  async take(req: Request, res: Response): Promise<OAuthFlow | null> {
    const id = readFlowId(req)
    this.clearCookie(res)
    if (!id) return null

    const saved = await this.redis.getDel(flowKey(id))
    if (!saved) return null
    return JSON.parse(saved) as OAuthFlow
  }

  async saveConfirmation(res: Response, confirmation: PendingConfirmation): Promise<void> {
    await this.save(res, confirmKey, confirmation)
  }

  async readConfirmation(req: Request): Promise<{ id: string; confirmation: PendingConfirmation } | null> {
    const id = readFlowId(req)
    if (!id) return null
    const saved = await this.redis.get(confirmKey(id))
    return saved ? { id, confirmation: JSON.parse(saved) as PendingConfirmation } : null
  }

  async consumeConfirmation(id: string): Promise<boolean> {
    return (await this.redis.getDel(confirmKey(id))) !== null
  }

  clearCookie(res: Response): void {
    res.clearCookie(OAUTH_COOKIE, this.cookieOptions())
  }

  private async save(res: Response, key: (id: string) => string, record: OAuthFlow | PendingConfirmation): Promise<void> {
    const id = randomBytes(32).toString('base64url')
    await this.redis.set(key(id), JSON.stringify(record), { EX: FLOW_SECONDS })
    res.cookie(OAUTH_COOKIE, id, { ...this.cookieOptions(), maxAge: FLOW_SECONDS * 1000 })
  }

  private async discard(id: string | null): Promise<void> {
    if (id) await this.redis.del(flowKey(id))
  }

  private cookieOptions(): CookieOptions {
    return { ...sessionCookieOptions(this.production), path: COOKIE_PATH }
  }
}

function readFlowId(req: Request): string | null {
  const value = readCookie(req, OAUTH_COOKIE)
  if (!value || !FLOW_ID.test(value)) return null
  return value
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie
  if (!header) return null

  for (const pair of header.split(';')) {
    const separator = pair.indexOf('=')
    if (separator === -1) continue
    if (pair.slice(0, separator).trim() !== name) continue
    return pair.slice(separator + 1).trim()
  }
  return null
}
