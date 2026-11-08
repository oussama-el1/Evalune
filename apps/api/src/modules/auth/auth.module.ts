// Owner: Member 1
import { Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password/password.service'
import { SessionService } from './session/session.service'
import { AuthTokenService } from './tokens/auth-token.service'

@Module({
  imports: [UsersModule, OrganizationsModule, NotificationsModule],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, LoginThrottleService, AuthTokenService],
  exports: [SessionService],
})
export class AuthModule {}
