import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const FILE_LINK_WINDOW_SECONDS = 600

@Injectable()
export class FileLinks {
  private readonly secret: string

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('FILE_URL_SECRET')
    if (config.get<string>('NODE_ENV') === 'production' && this.secret.length < 32) {
      throw new Error('FILE_URL_SECRET must be at least 32 characters in production.')
    }
  }

  url(fileId: string, now = Date.now()): string {
    const exp = expiry(now)
    return `/api/v1/files/${fileId}/content?exp=${exp}&sig=${this.sign(fileId, exp)}`
  }

  verify(fileId: string, exp: string | undefined, sig: string | undefined, now = Date.now()): number | null {
    if (!exp || !sig || !/^\d{1,12}$/.test(exp)) return null
    const remaining = Number(exp) - Math.floor(now / 1000)
    if (remaining <= 0 || remaining > 2 * FILE_LINK_WINDOW_SECONDS) return null
    const expected = Buffer.from(this.sign(fileId, Number(exp)))
    const given = Buffer.from(sig)
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    return remaining
  }

  private sign(fileId: string, exp: number): string {
    return createHmac('sha256', this.secret).update(`${fileId}.${exp}`).digest('base64url')
  }
}

function expiry(now: number): number {
  return (Math.floor(now / 1000 / FILE_LINK_WINDOW_SECONDS) + 2) * FILE_LINK_WINDOW_SECONDS
}
