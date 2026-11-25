import { Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { OAuthProvider } from '@evalune/contracts'
import { SessionService } from '../session/session.service'
import { OAuthAccountsService } from './oauth-accounts.service'
import { OAuthFailure } from './oauth-failure'
import { OAuthFlowStore, type OAuthFlow } from './oauth-flow.store'
import { OAuthPictureService } from './oauth-picture.service'
import { OAuthProvidersService } from './oauth-providers.service'
import { oauthPagePath, safeNextPath } from './oauth-redirects'

/** Runs a sign-in with Google or 42 from our side: where the browser goes at each step. */
@Injectable()
export class OAuthSignInService {
  constructor(
    private readonly providers: OAuthProvidersService,
    private readonly flows: OAuthFlowStore,
    private readonly accounts: OAuthAccountsService,
    private readonly sessions: SessionService,
    private readonly pictures: OAuthPictureService,
  ) {}

  async start(provider: OAuthProvider, next: unknown, req: Request, res: Response): Promise<string> {
    if (!this.providers.isEnabled(provider)) {
      return oauthPagePath(provider, 'error', { code: 'OAUTH_NOT_CONFIGURED' })
    }

    const secrets = this.providers.newFlowSecrets(provider)
    let providerAddress: URL
    try {
      providerAddress = await this.providers.authorizationUrl(provider, secrets)
    } catch (error) {
      return failurePage(provider, error)
    }

    await this.flows.start(req, res, { provider, ...secrets, next: safeNextPath(next) })
    return providerAddress.toString()
  }

  async finish(provider: OAuthProvider, req: Request, res: Response): Promise<string> {
    const flow = await this.flows.take(req, res)
    try {
      return await this.signInWithFlow(provider, flow, req, res)
    } catch (error) {
      return failurePage(provider, error)
    }
  }

  private async signInWithFlow(provider: OAuthProvider, flow: OAuthFlow | null, req: Request, res: Response): Promise<string> {
    if (!flow || flow.provider !== provider) {
      throw OAuthFailure.error('OAUTH_STATE_MISMATCH', 'This browser has no sign-in waiting for this provider.')
    }

    const profile = await this.providers.complete(provider, callbackQuery(req), flow)
    if (!profile.emailVerified) {
      throw OAuthFailure.error('OAUTH_EMAIL_NOT_VERIFIED', 'The provider has not verified this email.')
    }

    const match = await this.accounts.match(profile)
    if (match.outcome === 'link') {
      await this.flows.saveLink(res, { provider, providerUserId: profile.providerUserId, userId: match.userId })
      return oauthPagePath(provider, 'link', nextQuery(flow.next))
    }

    if (match.fromProvider) await this.pictures.importAsAvatar(match.userId, profile)
    await this.sessions.start(req, match.userId, { rememberMe: false })
    return oauthPagePath(provider, 'success', nextQuery(flow.next))
  }
}

function callbackQuery(req: Request): string {
  const start = req.originalUrl.indexOf('?')
  return start === -1 ? '' : req.originalUrl.slice(start)
}

function nextQuery(next: string | null): Record<string, string> {
  return next ? { next } : {}
}

function failurePage(provider: OAuthProvider, error: unknown): string {
  if (!(error instanceof OAuthFailure)) throw error
  if (error.outcome === 'denied') return oauthPagePath(provider, 'denied')
  if (!error.code) throw error
  return oauthPagePath(provider, 'error', { code: error.code })
}
