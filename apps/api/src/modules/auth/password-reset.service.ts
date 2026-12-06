import { HttpStatus, Injectable, Logger } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { MailService } from '../notifications/mail/mail.service'
import { UsersService } from '../users/users.service'
import { AppLinksService } from '../notifications/mail/app-links.service'
import { runInBackground } from './background'
import type { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto'
import { EmailSendLimitService } from './email-send-limit.service'
import { noPasswordEmail, passwordChangedEmail, passwordResetEmail } from './emails/auth-emails'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password/password.service'
import { SessionService } from './session/session.service'
import { AuthTokenService } from './tokens/auth-token.service'

const invalidLink = () =>
  new AppError(HttpStatus.CONFLICT, 'TOKEN_INVALID', 'This link is invalid or has expired. Ask for a new one.')

/** Forgot/reset password Service. */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name)

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: AuthTokenService,
    private readonly sessions: SessionService,
    private readonly throttle: LoginThrottleService,
    private readonly mail: MailService,
    private readonly sendLimit: EmailSendLimitService,
    private readonly links: AppLinksService,
  ) {}

  async forgot(dto: ForgotPasswordDto): Promise<void> {
    runInBackground(this.logger, 'forgot password', async () => {
      const user = await this.users.findForLogin(dto.email)
      if (!user || user.deleted) return
      if (!(await this.sendLimit.allow(dto.email))) return
      if (!user.passwordHash) {
        await this.mail.send(noPasswordEmail(dto.email, this.links.url('/sign-in')))
        return
      }
      const token = await this.tokens.issue(user.id, 'password_reset')
      await this.mail.send(passwordResetEmail(dto.email, this.links.withToken('/reset-password', token)))
    })
  }

  async reset(dto: ResetPasswordDto): Promise<void> {
    const result = await this.tokens.consume(dto.token, 'password_reset')
    if (!result) throw invalidLink()
    const user = await this.users.getCurrentUser(result.userId)
    if (!user) throw invalidLink()

    await this.users.setPasswordHash(user.id, await this.passwords.hash(dto.password))
    await this.users.markEmailVerified(user.id)
    await this.sessions.revokeAllForUser(user.id)
    await this.throttle.clearEmail(user.email)
    runInBackground(this.logger, 'password changed email', () =>
      this.mail.send(passwordChangedEmail(user.email, this.links.url('/forgot-password'))),
    )
  }
}
