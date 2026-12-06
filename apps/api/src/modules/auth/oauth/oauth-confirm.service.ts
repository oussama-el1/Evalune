import { HttpStatus, Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { CurrentUser } from '@evalune/contracts'
import { AppError } from '../../../common/errors/app-error'
import { UsersService } from '../../users/users.service'
import type { LoginCandidate } from '../../users/users.types'
import { LoginThrottleService } from '../login-throttle.service'
import { PasswordService } from '../password/password.service'
import { SessionService } from '../session/session.service'
import { OAuthAccountsService } from './oauth-accounts.service'
import { OAuthFlowStore } from './oauth-flow.store'

/** POST /auth/oauth/confirm: the password of the existing account, once, then Google or 42 is added to it (A43). */
@Injectable()
export class OAuthConfirmService {
  constructor(
    private readonly flows: OAuthFlowStore,
    private readonly accounts: OAuthAccountsService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly throttle: LoginThrottleService,
    private readonly sessions: SessionService,
  ) {}

  async confirm(password: string, req: Request, res: Response): Promise<CurrentUser> {
    const pending = await this.flows.readConfirmation(req)
    const user = pending ? await this.users.getCurrentUser(pending.confirmation.userId) : null
    if (!pending || !user) throw this.expired(res)

    const account = await this.checkPassword(user.email, password)
    if (account.status === 'suspended') {
      throw new AppError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact your administrator.')
    }

    if (!(await this.flows.consumeConfirmation(pending.id))) throw this.expired(res)
    if (!(await this.accounts.tryAddIdentity(pending.confirmation))) throw this.expired(res)
    this.flows.clearCookie(res)

    await this.sessions.start(req, user.id, { rememberMe: false })
    return user
  }

  private async checkPassword(email: string, password: string): Promise<LoginCandidate> {
    await this.throttle.assertNotPaused(email)
    const candidate = await this.users.findForLogin(email)
    const right = candidate?.passwordHash
      ? await this.passwords.verify(candidate.passwordHash, password)
      : await this.passwords.verifyDummy(password).then(() => false)

    if (!candidate || !right) {
      await this.throttle.recordFailure(email)
      throw new AppError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Incorrect password.')
    }
    await this.throttle.clearEmail(email)
    return candidate
  }

  private expired(res: Response): AppError {
    this.flows.clearCookie(res)
    return new AppError(HttpStatus.CONFLICT, 'OAUTH_CONFIRM_EXPIRED', 'This request has expired. Sign in again.')
  }
}
