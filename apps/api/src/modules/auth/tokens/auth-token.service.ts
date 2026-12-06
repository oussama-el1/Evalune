import { Injectable } from '@nestjs/common'
import { createHash, randomBytes } from 'node:crypto'
import type { AuthTokenType } from '../../../generated/prisma/client'
import { PrismaService } from '../../../prisma/prisma.service'

const LIFETIME_MS: Record<AuthTokenType, number> = {
  email_verification: 24 * 60 * 60 * 1000,
  password_reset: 60 * 60 * 1000,
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex')

@Injectable()
export class AuthTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(userId: string, type: AuthTokenType): Promise<string> {
    const token = randomBytes(32).toString('base64url')
    await this.prisma.$transaction([
      this.prisma.authToken.deleteMany({ where: { userId, type, usedAt: null } }),
      this.prisma.authToken.create({
        data: { userId, type, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LIFETIME_MS[type]) },
      }),
    ])
    return token
  }

  async consume(token: string, type: AuthTokenType): Promise<{ userId: string } | null> {
    const now = new Date()
    const row = await this.prisma.authToken.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true, userId: true, type: true, usedAt: true, expiresAt: true },
    })
    if (!row || row.type !== type || row.usedAt || row.expiresAt <= now) return null

    const { count } = await this.prisma.authToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    })
    return count === 1 ? { userId: row.userId } : null
  }
}
