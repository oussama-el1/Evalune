import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import * as argon2 from 'argon2'
import { normalizePassword } from './password-policy'

/**
 * argon2id with OWASP's first recommended setting: 19 MiB of memory, 2 passes, 1 thread
 * (≈ 22 ms per hash on the dev machine). The setting is stored inside each hash, so it can be raised
 * later: old hashes still verify, and `needsRehash` tells login to upgrade them.
 */
const HASH_OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const

@Injectable()
export class PasswordService implements OnModuleInit {
  private readonly logger = new Logger(PasswordService.name)
  private dummyHash = ''

  /** A hash of a random password nobody knows, made once at startup, for verifyDummy. */
  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hash(randomBytes(32).toString('base64url'))
  }

  hash(password: string): Promise<string> {
    return argon2.hash(normalizePassword(password), HASH_OPTIONS)
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, normalizePassword(password))
    } catch {
      // A hash that isn't a valid argon2 string: nobody can sign in with it. Worth knowing about.
      this.logger.warn('A stored password hash could not be read.')
      return false
    }
  }

  /**
   * Login with an unknown email (or an OAuth-only account) still spends the time of a real check,
   * so the response time doesn't tell an attacker whether the account exists.
   */
  async verifyDummy(password: string): Promise<void> {
    await this.verify(this.dummyHash, password)
  }

  /** True when the hash was made with older, weaker settings: rehash it after a successful login. */
  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, HASH_OPTIONS)
  }
}
