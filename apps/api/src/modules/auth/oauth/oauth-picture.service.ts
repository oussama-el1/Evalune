import { Injectable, Logger } from '@nestjs/common'
import { UsersService } from '../../users/users.service'
import { OAUTH_SEGMENTS, OAUTH_TIMEOUT_SECONDS } from './oauth.config'
import type { ProviderProfile } from './oauth-providers.service'

const PICTURE_MAX_BYTES = 2_097_152 // the avatar upload limit (F3)

/** The provider's picture as the new account's avatar. Never stops the sign-in. */
@Injectable()
export class OAuthPictureService {
  private readonly logger = new Logger(OAuthPictureService.name)

  constructor(private readonly users: UsersService) {}

  async importAsAvatar(userId: string, profile: ProviderProfile): Promise<void> {
    if (!profile.pictureUrl) return
    try {
      const bytes = await download(profile.pictureUrl, profile.pictureToken)
      await this.users.importAvatar(userId, bytes, `${OAUTH_SEGMENTS[profile.provider]}-picture`)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      this.logger.warn(`The ${profile.provider} picture of user ${userId} was not imported: ${reason}`)
    }
  }
}

async function download(url: string, token: string | null): Promise<Buffer> {
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(OAUTH_TIMEOUT_SECONDS * 1000),
  })
  if (!response.ok || !response.body) throw new Error(`the picture address answered ${response.status}`)

  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.length
    if (size > PICTURE_MAX_BYTES) throw new Error('the picture is larger than 2 MB')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
