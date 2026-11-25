import { Injectable } from '@nestjs/common'
import { Prisma } from '../../../generated/prisma/client'
import { isUniqueViolation } from '../../../prisma/prisma-errors'
import { PrismaService } from '../../../prisma/prisma.service'
import { UsersService } from '../../users/users.service'
import { OAuthFailure } from './oauth-failure'
import type { PendingLink } from './oauth-flow.store'
import type { ProviderProfile } from './oauth-providers.service'

const NAME_MAX_CHARACTERS = 100

export interface AccountMatch {
  outcome: 'success' | 'link'
  userId: string
  /** Created or taken over now: its name and picture come from the provider. */
  fromProvider: boolean
}

class AccountChanged extends Error {}


@Injectable()
export class OAuthAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  async match(profile: ProviderProfile): Promise<AccountMatch> {
    try {
      return await this.matchOnce(profile)
    } catch (error) {
      if (!isUniqueViolation(error) && !(error instanceof AccountChanged)) throw error
      return this.matchOnce(profile)
    }
  }

  async addLink(link: PendingLink): Promise<boolean> {
    try {
      await this.prisma.oAuthIdentity.create({
        data: { userId: link.userId, provider: link.provider, providerUserId: link.providerUserId },
        select: { id: true },
      })
      return true
    } catch (error) {
      if (isUniqueViolation(error)) return false
      throw error
    }
  }

  private async matchOnce(profile: ProviderProfile): Promise<AccountMatch> {
    const linkedUserId = await this.linkedUserId(profile)
    if (linkedUserId) return this.signInLinked(linkedUserId)

    const account = await this.users.findForLogin(profile.email)
    if (!account) return this.createAccount(profile)
    if (account.status === 'suspended') throw suspended()
    if (!account.emailVerified) return this.takeOver(account.id, profile)
    if (account.passwordHash) return { outcome: 'link', userId: account.id, fromProvider: false }
    throw OAuthFailure.error('OAUTH_USE_OTHER_PROVIDER', 'This account signs in with its other provider.')
  }

  private async linkedUserId(profile: ProviderProfile): Promise<string | null> {
    const identity = await this.prisma.oAuthIdentity.findUnique({
      where: { provider_providerUserId: { provider: profile.provider, providerUserId: profile.providerUserId } },
      select: { userId: true },
    })
    return identity?.userId ?? null
  }

  private async signInLinked(userId: string): Promise<AccountMatch> {
    const access = await this.users.getAccessProfile(userId)
    if (!access || access.deleted) throw new Error(`An OAuth identity points at the deleted account ${userId}.`)
    if (access.status === 'suspended') throw suspended()
    return { outcome: 'success', userId, fromProvider: false }
  }

  private createAccount(profile: ProviderProfile): Promise<AccountMatch> {
    return this.prisma.$transaction(async (tx) => {
      const userId = await this.users.createFromOAuth(tx, { email: profile.email, name: nameFromProfile(profile) })
      await addIdentity(tx, userId, profile)
      return { outcome: 'success', userId, fromProvider: true }
    })
  }

  private takeOver(userId: string, profile: ProviderProfile): Promise<AccountMatch> {
    return this.prisma.$transaction(async (tx) => {
      const taken = await this.users.takeOverUnverified(tx, userId, nameFromProfile(profile))
      if (!taken) throw new AccountChanged()
      await addIdentity(tx, userId, profile)
      return { outcome: 'success', userId, fromProvider: true }
    })
  }
}

async function addIdentity(tx: Prisma.TransactionClient, userId: string, profile: ProviderProfile): Promise<void> {
  await tx.oAuthIdentity.create({
    data: { userId, provider: profile.provider, providerUserId: profile.providerUserId },
    select: { id: true },
  })
}

export function nameFromProfile(profile: ProviderProfile): string {
  const name = profile.name ?? profile.email.split('@')[0]
  return Array.from(name.trim()).slice(0, NAME_MAX_CHARACTERS).join('')
}

function suspended(): OAuthFailure {
  return OAuthFailure.error('ACCOUNT_SUSPENDED', 'This account is suspended.')
}
