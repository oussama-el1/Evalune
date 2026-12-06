import { HttpStatus, Injectable } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { AuthSessionState, CurrentUser } from '@evalune/contracts'
import { AppError } from '../../common/errors/app-error'
import { OrganizationsService } from '../organizations/organizations.service'
import { UsersService } from '../users/users.service'
import type { LoginDto } from './dto/login.dto'
import type { OnboardingDto } from './dto/onboarding.dto'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password/password.service'
import { checkSession } from './session/check-session'
import { SessionService } from './session/session.service'

const invalidCredentials = () =>
  new AppError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Incorrect email or password.')

/** Auth service : Used by Auth controller */
@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly organizations: OrganizationsService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottleService,
  ) {}

  async login(dto: LoginDto, req: Request): Promise<CurrentUser> {
    await this.throttle.assertNotPaused(dto.email)

    // dummy verification
    const candidate = await this.users.findForLogin(dto.email)
    if (!candidate || candidate.deleted || !candidate.passwordHash) {
      await this.passwords.verifyDummy(dto.password)
      await this.throttle.recordFailure(dto.email)
      throw invalidCredentials()
    }
    // verify password for real user
    if (!(await this.passwords.verify(candidate.passwordHash, dto.password))) {
      await this.throttle.recordFailure(dto.email)
      throw invalidCredentials()
    }

    // clear throttle on success
    await this.throttle.clearEmail(dto.email)
    if (candidate.status === 'suspended') {
      throw new AppError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact your administrator.')
    }

    if (!candidate.emailVerified) {
      throw new AppError(
        HttpStatus.FORBIDDEN,
        'EMAIL_NOT_VERIFIED',
        'Confirm your email address first: use the link we sent you, or ask for a new one.',
      )
    }
    if (this.passwords.needsRehash(candidate.passwordHash)) {
      await this.users.setPasswordHash(candidate.id, await this.passwords.hash(dto.password))
    }

    await this.sessions.start(req, candidate.id, { rememberMe: dto.rememberMe ?? false })
    return this.requireCurrentUser(candidate.id)
  }

  onboard(userId: string, dto: OnboardingDto): Promise<CurrentUser> {
    return this.users.completeOnboarding(userId, { role: dto.role, name: dto.name })
  }

  async logout(req: Request, res: Response): Promise<void> {
    await this.sessions.end(req, res)
  }

  async getSessionState(req: Request, res: Response): Promise<AuthSessionState> {
    const check = await checkSession(req, res, this.sessions, this.users)
    if ('signedOut' in check) return { user: null, reason: check.signedOut }

    const userId = check.auth.userId
    const [user, organizations] = await Promise.all([
      this.users.getCurrentUser(userId),
      this.organizations.listForUser(userId),
    ])
    if (!user) return { user: null, reason: 'revoked' }

    return { user, organizations, expiresAt: sessionEnd(req) }
  }

  private async requireCurrentUser(userId: string): Promise<CurrentUser> {
    const user = await this.users.getCurrentUser(userId)
    if (!user) throw new AppError(HttpStatus.UNAUTHORIZED, 'SESSION_REVOKED', 'You have been signed out.')
    return user
  }
}

/** The earlier of the idle end and the absolute end of the session (A19). */
function sessionEnd(req: Request): string {
  const idleEnd = Date.now() + (req.session.cookie.originalMaxAge ?? 0)
  const end = Math.min(idleEnd, req.session.absoluteExpiresAt ?? idleEnd)
  return new Date(end).toISOString()
}
