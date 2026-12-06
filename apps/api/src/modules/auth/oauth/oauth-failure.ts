import * as client from 'openid-client'
import type { OAuthErrorCode } from '@evalune/contracts'

export class OAuthFailure extends Error {
  constructor(
    readonly outcome: 'denied' | 'error',
    readonly code: OAuthErrorCode | null,
    message: string,
  ) {
    super(message)
    this.name = 'OAuthFailure'
  }

  static denied(): OAuthFailure {
    return new OAuthFailure('denied', null, 'The person cancelled at the provider.')
  }

  static error(code: OAuthErrorCode, message: string): OAuthFailure {
    return new OAuthFailure('error', code, message)
  }
}

export function failureFromLibrary(error: unknown): OAuthFailure {
  if (error instanceof OAuthFailure) return error

  if (error instanceof client.AuthorizationResponseError) {
    if (error.error === 'access_denied') return OAuthFailure.denied()
    return OAuthFailure.error('OAUTH_PROVIDER_ERROR', `The provider refused: ${error.error}`)
  }
  if (error instanceof client.ResponseBodyError) {
    return OAuthFailure.error('OAUTH_PROVIDER_ERROR', `The provider answered ${error.status} ${error.error}`)
  }
  if (error instanceof client.ClientError) {
    return OAuthFailure.error('OAUTH_PROVIDER_ERROR', `${error.code ?? 'ClientError'}: ${error.message}`)
  }
  const message = error instanceof Error ? error.message : String(error)
  return OAuthFailure.error('OAUTH_PROVIDER_ERROR', `Request to the provider failed: ${message}`)
}
