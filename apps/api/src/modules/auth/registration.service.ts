import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import type { Request } from 'express'
import type { CurrentUser } from '@evalune/contracts'
import { AppError, type ErrorBody } from '../../common/errors/app-error'
import { MailService } from '../notifications/mail/mail.service'
import { UsersService } from '../users/users.service'
import type { ConfirmEmailDto, ResendVerificationDto } from './dto/email-verification.dto'
import type { RegisterDto } from './dto/register.dto'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { runInBackground } from './background'
import { EmailSendLimitService } from './email-send-limit.service'
import { alreadyRegisteredEmail, verificationEmail } from './emails/auth-emails'
import { PasswordService } from './password/password.service'
import { SessionService } from './session/session.service'
import { AuthTokenService } from './tokens/auth-token.service'

const invalidLink = () =>
  new AppError(HttpStatus.CONFLICT, 'TOKEN_INVALID', 'This link is invalid or has expired. Ask for a new one.')

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name)

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: AuthTokenService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
    private readonly sendLimit: EmailSendLimitService,
    private readonly links: AppLinksService,
  ) {}

  async register(dto: RegisterDto): Promise<void> {
    const passwordHash = await this.passwords.hash(dto.password)
    runInBackground(this.logger, 'register', () => this.processRegistration(dto, passwordHash))
  }

  async resend(dto: ResendVerificationDto): Promise<void> {
    runInBackground(this.logger, 'resend', async () => {
      const user = await this.users.findForLogin(dto.email)
      if (user && !user.emailVerified && !user.deleted) await this.sendVerification(user.id, dto.email)
    })
  }

  async confirm(dto: ConfirmEmailDto, req: Request): Promise<CurrentUser> {
    const result = await this.tokens.consume(dto.token, 'email_verification')
    if (!result) throw invalidLink()
    const profile = await this.users.getAccessProfile(result.userId)
    if (!profile || profile.deleted) throw invalidLink()

    await this.users.markEmailVerified(result.userId)
    if (profile.status === 'suspended') {
      throw new AppError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', 'This account is suspended. Contact your administrator.')
    }
    await this.sessions.start(req, result.userId, { rememberMe: false })
    const user = await this.users.getCurrentUser(result.userId)
    if (!user) throw invalidLink()
    return user
  }

  private async processRegistration(dto: RegisterDto, passwordHash: string): Promise<void> {
    let existing = await this.users.findForLogin(dto.email)
    if (!existing) {
      try {
        const created = await this.users.create({ email: dto.email, name: dto.name, passwordHash })
        await this.sendVerification(created.id, dto.email)
        return
      } catch (error) {
        if (!isEmailTaken(error)) throw error
        existing = await this.users.findForLogin(dto.email)
        if (!existing) return
      }
    }
    if (existing.deleted) return

    if (existing.emailVerified) {
      if (await this.sendLimit.allow(dto.email)) {
        await this.mail.send(alreadyRegisteredEmail(dto.email, this.links.url('/sign-in'), this.links.url('/forgot-password')))
      }
      return
    }

    // F2 answer 2: a pending sign-up is replaced, and only the newest link works.
    if (await this.users.replacePendingRegistration(existing.id, { name: dto.name, passwordHash })) {
      await this.sendVerification(existing.id, dto.email)
    }
  }

  private async sendVerification(userId: string, email: string): Promise<void> {
    if (!(await this.sendLimit.allow(email))) return
    const token = await this.tokens.issue(userId, 'email_verification')
    await this.mail.send(verificationEmail(email, this.links.withToken('/verify-email', token)))
  }
}

function isEmailTaken(error: unknown): boolean {
  return error instanceof AppError && (error.getResponse() as ErrorBody).code === 'EMAIL_TAKEN'
}
