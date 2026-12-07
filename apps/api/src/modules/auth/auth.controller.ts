import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import type { AuthSessionState, CurrentUser } from '@evalune/contracts'
import { Public } from '../access-control/decorators/public.decorator'
import { AuthService } from './auth.service'
import { ConfirmEmailDto, ResendVerificationDto } from './dto/email-verification.dto'
import { EmailSendLimitService } from './email-send-limit.service'
import { LoginDto } from './dto/login.dto'
import { OnboardingDto } from './dto/onboarding.dto'
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto'
import { PasswordResetService } from './password-reset.service'
import { RegisterDto } from './dto/register.dto'
import { RegistrationService } from './registration.service'
import { CurrentUser as SignedIn } from './session/current-user.decorator'
import type { SessionUser } from './session/session.types'

/** auth controler */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly registration: RegistrationService,
    private readonly passwordReset: PasswordResetService,
    private readonly sendLimit: EmailSendLimitService,
  ) {}

  /** postAuthPasswordForgot: 202, 422 for invalid email, 429 when this network asked for too many emails */
  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  async forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request): Promise<void> {
    await this.sendLimit.assertIpAllowed(req.ip)
    return this.passwordReset.forgot(dto)
  }

  /** postAuthPasswordReset: 204 (every session signed out, sign in again), 409 TOKEN_INVALID, 422. */
  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    return this.passwordReset.reset(dto)
  }

  /** postAuthRegister: 202; 422 for invalid fields. */
  @Public()
  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  register(@Body() dto: RegisterDto): Promise<void> {
    return this.registration.register(dto)
  }

  /** postAuthEmailVerificationConfirm: (200 + cookie), or 409. */
  @Public()
  @Post('email-verification/confirm')
  @HttpCode(HttpStatus.OK)
  confirmEmail(@Body() dto: ConfirmEmailDto, @Req() req: Request): Promise<CurrentUser> {
    return this.registration.confirm(dto, req)
  }

  /** postAuthEmailVerificationRequest: 202, 429 when this network asked for too many emails. */
  @Public()
  @Post('email-verification/request')
  @HttpCode(HttpStatus.ACCEPTED)
  async resendVerification(@Body() dto: ResendVerificationDto, @Req() req: Request): Promise<void> {
    await this.sendLimit.assertIpAllowed(req.ip)
    return this.registration.resend(dto)
  }

  /** postAuthLogin: 200 + session cookie, 401, 403, 422, 429. */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<CurrentUser> {
    return this.auth.login(dto, req)
  }

  /** postAuthLogout: 204 and the cookie cleared. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    return this.auth.logout(req, res)
  }

  /** postAuthOnboarding: 200, 409 ALREADY_ONBOARDED, 422. */
  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  onboarding(@SignedIn() user: SessionUser, @Body() dto: OnboardingDto): Promise<CurrentUser> {
    return this.auth.onboard(user.userId, dto)
  }

  /** getAuthSession: 200 with the signed-in user, or 200 with `user: null` and the reason for a visitor. */
  @Public()
  @Get('session')
  session(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AuthSessionState> {
    return this.auth.getSessionState(req, res)
  }
}
