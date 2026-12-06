import { Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { OAuthProvider } from '@evalune/contracts'
import { UsersService } from '../../users/users.service'
import { SessionService } from '../session/session.service'
import { OAuthAccountsService } from './oauth-accounts.service'
import { OAuthFailure } from './oauth-failure'
import { OAuthFlowStore, type OAuthFlow } from './oauth-flow.store'
import { OAuthPictureService } from './oauth-picture.service'
import { OAuthProvidersService } from './oauth-providers.service'
import { oauthPagePath, safeNextPath } from './oauth-redirects'

const LINK_MODE = { mode: 'link' }
const SIGN_IN_THEN_PROFILE = `/sign-in?next=${encodeURIComponent('/profile')}`

@Injectable()
export class OAuthSignInService {
  constructor(
    private readonly providers: OAuthProvidersService,
    private readonly flows: OAuthFlowStore,
    private readonly accounts: OAuthAccountsService,
    private readonly sessions: SessionService,
    private readonly pictures: OAuthPictureService,
    private readonly users: UsersService,
  ) {}

  async start(provider: OAuthProvider, next: unknown, req: Request, res: Response): Promise<string> {
    return this.begin(provider, { next: safeNextPath(next), linkUserId: null }, req, res)
  }

  /** From the profile's Link button */
  async startLink(provider: OAuthProvider, req: Request, res: Response): Promise<string> {
    const userId = await this.activeSessionUser(req, res)
    if (!userId) return SIGN_IN_THEN_PROFILE
    return this.begin(provider, { next: null, linkUserId: userId }, req, res)
  }

  async finish(provider: OAuthProvider, req: Request, res: Response): Promise<string> {
    const flow = await this.flows.take(req, res)
    const pageQuery = flow?.linkUserId ? LINK_MODE : {}
    try {
      if (!flow || flow.provider !== provider) {
        throw OAuthFailure.error('OAUTH_STATE_MISMATCH', 'This browser has no sign-in waiting for this provider.')
      }
      if (flow.linkUserId) return await this.linkWithFlow(provider, flow, flow.linkUserId, req, res)
      return await this.signInWithFlow(provider, flow, req, res)
    } catch (error) {
      return failurePage(provider, error, pageQuery)
    }
  }

  private async begin(
    provider: OAuthProvider,
    purpose: Pick<OAuthFlow, 'next' | 'linkUserId'>,
    req: Request,
    res: Response,
  ): Promise<string> {
    const pageQuery = purpose.linkUserId ? LINK_MODE : {}
    if (!this.providers.isEnabled(provider)) {
      return oauthPagePath(provider, 'error', { code: 'OAUTH_NOT_CONFIGURED', ...pageQuery })
    }

    const secrets = this.providers.newFlowSecrets(provider)
    let providerAddress: URL
    try {
      providerAddress = await this.providers.authorizationUrl(provider, secrets)
    } catch (error) {
      return failurePage(provider, error, pageQuery)
    }

    await this.flows.start(req, res, { provider, ...secrets, ...purpose })
    return providerAddress.toString()
  }

  private async linkWithFlow(provider: OAuthProvider, flow: OAuthFlow, userId: string, req: Request, res: Response): Promise<string> {
    if ((await this.activeSessionUser(req, res)) !== userId) {
      throw OAuthFailure.error('OAUTH_STATE_MISMATCH', 'The account that started the link is no longer signed in here.')
    }
    const profile = await this.providers.complete(provider, callbackQuery(req), flow)
    await this.accounts.linkToUser(userId, profile)
    return oauthPagePath(provider, 'success', LINK_MODE)
  }

  private async signInWithFlow(provider: OAuthProvider, flow: OAuthFlow, req: Request, res: Response): Promise<string> {
    const profile = await this.providers.complete(provider, callbackQuery(req), flow)
    if (!profile.emailVerified) {
      throw OAuthFailure.error('OAUTH_EMAIL_NOT_VERIFIED', 'The provider has not verified this email.')
    }

    const match = await this.accounts.match(profile)
    if (match.outcome === 'confirm') {
      await this.flows.saveConfirmation(res, { provider, providerUserId: profile.providerUserId, userId: match.userId })
      return oauthPagePath(provider, 'confirm', nextQuery(flow.next))
    }

    if (match.fromProvider) await this.pictures.importAsAvatar(match.userId, profile)
    await this.sessions.start(req, match.userId, { rememberMe: false })
    return oauthPagePath(provider, 'success', nextQuery(flow.next))
  }

  private async activeSessionUser(req: Request, res: Response): Promise<string | null> {
    const session = await this.sessions.getSessionUser(req, res)
    if (!session) return null
    const access = await this.users.getAccessProfile(session.userId)
    if (!access || access.deleted || access.status !== 'active') return null
    return session.userId
  }
}

function callbackQuery(req: Request): string {
  const start = req.originalUrl.indexOf('?')
  return start === -1 ? '' : req.originalUrl.slice(start)
}

function nextQuery(next: string | null): Record<string, string> {
  return next ? { next } : {}
}

function failurePage(provider: OAuthProvider, error: unknown, pageQuery: Record<string, string> = {}): string {
  if (!(error instanceof OAuthFailure)) throw error
  if (error.outcome === 'denied') return oauthPagePath(provider, 'denied', pageQuery)
  if (!error.code) throw error
  return oauthPagePath(provider, 'error', { code: error.code, ...pageQuery })
}
