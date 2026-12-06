import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import * as client from 'openid-client'
import type { OAuthProvider } from '@evalune/contracts'
import { OAUTH_TIMEOUT_SECONDS, readProviderSettings, type ProviderSettings } from './oauth.config'
import { OAuthFailure, failureFromLibrary } from './oauth-failure'

/** The random values of one sign-in. */
export interface OAuthFlowSecrets {
  state: string
  codeVerifier: string
  nonce: string | null
}

/** Who the person is at the provider. */
export interface ProviderProfile {
  provider: OAuthProvider
  providerUserId: string
  email: string
  emailVerified: boolean
  name: string | null
  pictureUrl: string | null
  pictureToken: string | null
}

type TokenAnswer = Awaited<ReturnType<typeof client.authorizationCodeGrant>>

@Injectable()
export class OAuthProvidersService {
  private readonly logger = new Logger(OAuthProvidersService.name)
  private readonly settings = new Map<OAuthProvider, ProviderSettings>()
  private readonly configurations = new Map<OAuthProvider, Promise<client.Configuration>>()

  constructor(config: ConfigService) {
    for (const provider of ['google', 'forty_two'] as const) {
      const settings = readProviderSettings(config, provider)
      if (settings) this.settings.set(provider, settings)
    }
  }

  isEnabled(provider: OAuthProvider): boolean {
    return this.settings.has(provider)
  }

  newFlowSecrets(provider: OAuthProvider): OAuthFlowSecrets {
    return {
      state: client.randomState(),
      codeVerifier: client.randomPKCECodeVerifier(),
      nonce: this.requireSettings(provider).usesIdToken ? client.randomNonce() : null,
    }
  }

  /** the provider address the browser is sent to. */
  async authorizationUrl(provider: OAuthProvider, secrets: OAuthFlowSecrets): Promise<URL> {
    const settings = this.requireSettings(provider)
    const parameters: Record<string, string> = {
      redirect_uri: settings.redirectUri,
      scope: settings.scope,
      state: secrets.state,
      code_challenge: await client.calculatePKCECodeChallenge(secrets.codeVerifier),
      code_challenge_method: 'S256',
    }
    if (secrets.nonce) parameters.nonce = secrets.nonce

    try {
      return client.buildAuthorizationUrl(await this.configuration(provider), parameters)
    } catch (error) {
      throw this.logged(provider, failureFromLibrary(error))
    }
  }

  async complete(provider: OAuthProvider, callbackQuery: string, secrets: OAuthFlowSecrets): Promise<ProviderProfile> {
    const settings = this.requireSettings(provider)
    const callback = callbackAddress(settings, callbackQuery)
    assertSameState(callback, secrets.state)

    try {
      const configuration = await this.configuration(provider)
      const tokens = await client.authorizationCodeGrant(configuration, callback, {
        pkceCodeVerifier: secrets.codeVerifier,
        expectedState: secrets.state,
        ...(secrets.nonce ? { expectedNonce: secrets.nonce } : {}),
      })
      if (provider === 'google') return googleProfile(settings, tokens)
      return await this.fortyTwoProfile(configuration, settings, tokens)
    } catch (error) {
      throw this.logged(provider, failureFromLibrary(error))
    }
  }

  private logged(provider: OAuthProvider, failure: OAuthFailure): OAuthFailure {
    if (failure.outcome === 'error') this.logger.warn(`${provider} sign-in failed: ${failure.message}`)
    return failure
  }

  private requireSettings(provider: OAuthProvider): ProviderSettings {
    const settings = this.settings.get(provider)
    if (!settings) throw OAuthFailure.error('OAUTH_NOT_CONFIGURED', `${provider} has no client id or secret.`)
    return settings
  }

  private configuration(provider: OAuthProvider): Promise<client.Configuration> {
    const known = this.configurations.get(provider)
    if (known) return known

    const created = this.createConfiguration(this.requireSettings(provider))
    this.configurations.set(provider, created)
    created.catch(() => this.configurations.delete(provider))
    return created
  }

  private async createConfiguration(settings: ProviderSettings): Promise<client.Configuration> {
    const execute = settings.allowHttp ? [client.allowInsecureRequests] : []

    if (settings.provider === 'google') {
      return client.discovery(settings.serverUrl, settings.clientId, settings.clientSecret, undefined, {
        execute,
        timeout: OAUTH_TIMEOUT_SECONDS,
      })
    }

    const configuration = new client.Configuration(fortyTwoMetadata(settings.serverUrl), settings.clientId, settings.clientSecret)
    configuration.timeout = OAUTH_TIMEOUT_SECONDS
    for (const enable of execute) enable(configuration)
    return configuration
  }

  private async fortyTwoProfile(
    configuration: client.Configuration,
    settings: ProviderSettings,
    tokens: TokenAnswer,
  ): Promise<ProviderProfile> {
    const meUrl = new URL('/v2/me', settings.serverUrl)
    const response = await client.fetchProtectedResource(configuration, tokens.access_token, meUrl, 'GET')
    if (!response.ok) throw OAuthFailure.error('OAUTH_PROVIDER_ERROR', `42 /v2/me answered ${response.status}`)

    const me = (await response.json()) as Record<string, unknown>
    const id = me.id
    if ((typeof id !== 'number' && typeof id !== 'string') || typeof me.email !== 'string' || !me.email) {
      throw OAuthFailure.error('OAUTH_PROVIDER_ERROR', '42 /v2/me has no id or email.')
    }
    return {
      provider: 'forty_two',
      providerUserId: String(id),
      email: me.email,
      emailVerified: true,
      name: firstText(me.usual_full_name, me.displayname, me.login),
      pictureUrl: allowedPicture(settings, fortyTwoPicture(me.image)),
      pictureToken: tokens.access_token,
    }
  }
}

function fortyTwoMetadata(serverUrl: URL): client.ServerMetadata {
  return {
    issuer: serverUrl.origin,
    authorization_endpoint: new URL('/oauth/authorize', serverUrl).toString(),
    token_endpoint: new URL('/oauth/token', serverUrl).toString(),
  }
}

function callbackAddress(settings: ProviderSettings, callbackQuery: string): URL {
  const address = new URL(settings.redirectUri)
  address.search = callbackQuery
  return address
}

function assertSameState(callback: URL, expectedState: string): void {
  if (callback.searchParams.get('state') !== expectedState) {
    throw OAuthFailure.error('OAUTH_STATE_MISMATCH', 'The callback state is not the one saved for this browser.')
  }
}

function googleProfile(settings: ProviderSettings, tokens: TokenAnswer): ProviderProfile {
  const claims = tokens.claims()
  if (!claims || typeof claims.email !== 'string' || !claims.email) {
    throw OAuthFailure.error('OAUTH_PROVIDER_ERROR', 'The Google ID token has no email.')
  }
  return {
    provider: 'google',
    providerUserId: claims.sub,
    email: claims.email,
    emailVerified: claims.email_verified === true,
    name: firstText(claims.name),
    pictureUrl: allowedPicture(settings, largerGooglePicture(claims.picture)),
    pictureToken: null,
  }
}

/** Google sends a 96 px picture (…=s96-c); the same address with =s512-c is 512 px. */
function largerGooglePicture(value: unknown): string | null {
  if (typeof value !== 'string') return null
  return value.replace(/=s\d+-c$/, '=s512-c')
}

/** 42: the large version, else the original. */
function fortyTwoPicture(image: unknown): string | null {
  if (!image || typeof image !== 'object') return null
  const { link, versions } = image as { link?: unknown; versions?: { large?: unknown } }
  return firstText(versions?.large, link)
}

/** Only https, and only from the provider's own picture host: the API downloads this address. */
function allowedPicture(settings: ProviderSettings, value: string | null): string | null {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  const protocolOk = url.protocol === 'https:' || (settings.allowHttp && url.protocol === 'http:')
  const hostOk = settings.pictureHosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  return protocolOk && hostOk ? url.toString() : null
}

function firstText(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}
