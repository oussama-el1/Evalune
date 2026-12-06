import { HttpStatus, Injectable } from '@nestjs/common'
import type { OAuthProvider, SignInMethods } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { Prisma } from '../../../generated/prisma/client'
import { isUniqueViolation } from '../../../prisma/prisma-errors'
import { PrismaService } from '../../../prisma/prisma.service'
import { UsersService } from '../../users/users.service'
import { OAuthFailure } from './oauth-failure'
import type { PendingConfirmation } from './oauth-flow.store'
import type { ProviderProfile } from './oauth-providers.service'

const NAME_MAX_CHARACTERS = 100

export interface AccountMatch {
  outcome: 'success' | 'confirm'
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

  async linkToUser(userId: string, profile: ProviderProfile): Promise<void> {
    const owner = await this.linkedUserId(profile)
    if (owner === userId) return
    if (owner) throw alreadyLinked()

    const access = await this.users.getAccessProfile(userId)
    if (!access || access.deleted) throw OAuthFailure.error('OAUTH_STATE_MISMATCH', 'The account that started the link is gone.')
    if (access.status === 'suspended') throw suspended()

    const added = await this.tryAddIdentity({ provider: profile.provider, providerUserId: profile.providerUserId, userId })
    if (!added) throw alreadyLinked()
  }

  async signInMethods(userId: string): Promise<SignInMethods> {
    const [hasPassword, identities] = await Promise.all([
      this.users.hasPassword(userId),
      this.prisma.oAuthIdentity.findMany({
        where: { userId },
        select: { provider: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ])
    return {
      hasPassword,
      providers: identities.map((identity) => ({ provider: identity.provider, linkedAt: identity.createdAt.toISOString() })),
    }
  }

  async unlink(userId: string, provider: OAuthProvider): Promise<SignInMethods> {
    await this.prisma.$transaction(async (tx) => {
      const linked = await tx.$queryRaw<{ provider: OAuthProvider }[]>`
        SELECT provider FROM oauth_identities WHERE user_id = ${userId}::uuid FOR UPDATE`
      if (!linked.some((row) => row.provider === provider)) throw notLinked()
      if (linked.length === 1 && !(await this.users.hasPassword(userId))) throw lastSignInMethod()
      await tx.oAuthIdentity.deleteMany({ where: { userId, provider } })
    })
    return this.signInMethods(userId)
  }

  /** false when that provider account, or this user's identity for it, already exists. */
  async tryAddIdentity(identity: PendingConfirmation): Promise<boolean> {
    try {
      await this.prisma.oAuthIdentity.create({
        data: { userId: identity.userId, provider: identity.provider, providerUserId: identity.providerUserId },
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
    if (account.passwordHash) return { outcome: 'confirm', userId: account.id, fromProvider: false }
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

function alreadyLinked(): OAuthFailure {
  return OAuthFailure.error('OAUTH_ALREADY_LINKED', 'This provider account belongs to another user, or this user already has one.')
}

function notLinked(): AppError {
  return new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'This sign-in method is not linked to your account.')
}

function lastSignInMethod(): AppError {
  return new AppError(
    HttpStatus.CONFLICT,
    'OAUTH_LAST_SIGN_IN_METHOD',
    'This is your only way to sign in. Link another one first.',
  )
}

function suspended(): OAuthFailure {
  return OAuthFailure.error('ACCOUNT_SUSPENDED', 'This account is suspended.')
}
