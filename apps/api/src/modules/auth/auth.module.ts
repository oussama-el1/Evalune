// Owner: Member 1
import { Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { EmailSendLimitService } from './email-send-limit.service'
import { LoginThrottleService } from './login-throttle.service'
import { OAuthProvidersService } from './oauth/oauth-providers.service'
import { PasswordResetService } from './password-reset.service'
import { PasswordService } from './password/password.service'
import { RegistrationService } from './registration.service'
import { SessionService } from './session/session.service'
import { AuthTokenService } from './tokens/auth-token.service'

@Module({
  imports: [UsersModule, OrganizationsModule, NotificationsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    RegistrationService,
    PasswordService,
    SessionService,
    LoginThrottleService,
    AuthTokenService,
    EmailSendLimitService,
    PasswordResetService,
    OAuthProvidersService,
  ],
  exports: [SessionService],
})
export class AuthModule {}
