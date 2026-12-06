import type { ConfigService } from '@nestjs/config'
import type { OAuthProvider, OAuthProviderSegment as ContractSegments } from '@evalune/contracts'
import { isProduction } from '../session/session.config'

export const OAUTH_TIMEOUT_SECONDS = 5

export const OAUTH_SEGMENTS = { google: 'google', forty_two: '42' } as const satisfies typeof ContractSegments

interface ProviderDefinition {
  envPrefix: string
  defaultServerUrl: string
  scope: string
  usesIdToken: boolean
  pictureHosts: string[]
}

const PROVIDERS: Record<OAuthProvider, ProviderDefinition> = {
  google: {
    envPrefix: 'OAUTH_GOOGLE',
    defaultServerUrl: 'https://accounts.google.com',
    scope: 'openid email profile',
    usesIdToken: true,
    pictureHosts: ['googleusercontent.com'],
  },
  forty_two: {
    envPrefix: 'OAUTH_FORTY_TWO',
    defaultServerUrl: 'https://api.intra.42.fr',
    scope: 'public',
    usesIdToken: false,
    pictureHosts: ['intra.42.fr'],
  },
}

export interface ProviderSettings {
  provider: OAuthProvider
  clientId: string
  clientSecret: string
  serverUrl: URL
  scope: string
  usesIdToken: boolean
  redirectUri: string
  allowHttp: boolean
  pictureHosts: string[]
}

export function readProviderSettings(config: ConfigService, provider: OAuthProvider): ProviderSettings | null {
  const definition = PROVIDERS[provider]
  const clientId = config.get<string>(`${definition.envPrefix}_CLIENT_ID`)?.trim()
  const clientSecret = config.get<string>(`${definition.envPrefix}_CLIENT_SECRET`)?.trim()
  if (!clientId || !clientSecret) return null

  const serverUrl = new URL(config.get<string>(`${definition.envPrefix}_SERVER_URL`) || definition.defaultServerUrl)
  const testServer = serverUrl.origin !== new URL(definition.defaultServerUrl).origin
  return {
    provider,
    clientId,
    clientSecret,
    serverUrl,
    scope: definition.scope,
    usesIdToken: definition.usesIdToken,
    redirectUri: callbackUrl(config, provider),
    allowHttp: serverUrl.protocol === 'http:' && !isProduction(config),
    pictureHosts: testServer ? [...definition.pictureHosts, serverUrl.hostname] : definition.pictureHosts,
  }
}

export function callbackUrl(config: ConfigService, provider: OAuthProvider): string {
  const path = `/api/v1/auth/oauth/${OAUTH_SEGMENTS[provider]}/callback`
  return new URL(path, config.getOrThrow<string>('APP_URL')).toString()
}
