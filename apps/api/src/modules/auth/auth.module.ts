// Owner: Member 1
import { Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { EmailSendLimitService } from './email-send-limit.service'
import { LoginThrottleService } from './login-throttle.service'
import { OAuthAccountsService } from './oauth/oauth-accounts.service'
import { OAuthController } from './oauth/oauth.controller'
import { SignInMethodsController } from './oauth/sign-in-methods.controller'
import { OAuthFlowStore } from './oauth/oauth-flow.store'
import { OAuthConfirmService } from './oauth/oauth-confirm.service'
import { OAuthPictureService } from './oauth/oauth-picture.service'
import { OAuthProvidersService } from './oauth/oauth-providers.service'
import { OAuthSignInService } from './oauth/oauth-sign-in.service'
import { FirstAdminService } from './first-admin.service'
import { PasswordResetService } from './password-reset.service'
import { PasswordService } from './password/password.service'
import { RegistrationService } from './registration.service'
import { SessionService } from './session/session.service'
import { AuthTokenService } from './tokens/auth-token.service'

@Module({
  imports: [UsersModule, OrganizationsModule, NotificationsModule],
  controllers: [AuthController, OAuthController, SignInMethodsController],
  providers: [
    AuthService,
    FirstAdminService,
    RegistrationService,
    PasswordService,
    SessionService,
    LoginThrottleService,
    AuthTokenService,
    EmailSendLimitService,
    PasswordResetService,
    OAuthProvidersService,
    OAuthFlowStore,
    OAuthSignInService,
    OAuthAccountsService,
    OAuthPictureService,
    OAuthConfirmService,
  ],
  exports: [SessionService],
})
export class AuthModule {}
