import { Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { OAuthProvider } from '@evalune/contracts'
import { OAuthFailure } from './oauth-failure'
import { OAuthFlowStore } from './oauth-flow.store'
import { OAuthProvidersService } from './oauth-providers.service'
import { oauthPagePath, safeNextPath } from './oauth-redirects'

/** Runs a sign-in with Google or 42 from our side: where the browser goes at each step. */
@Injectable()
export class OAuthSignInService {
  constructor(
    private readonly providers: OAuthProvidersService,
    private readonly flows: OAuthFlowStore,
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
      return errorPage(provider, error)
    }

    await this.flows.start(req, res, { provider, ...secrets, next: safeNextPath(next) })
    return providerAddress.toString()
  }
}

function errorPage(provider: OAuthProvider, error: unknown): string {
  if (!(error instanceof OAuthFailure) || !error.code) throw error
  return oauthPagePath(provider, 'error', { code: error.code })
}
