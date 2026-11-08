// Owner: Member 1
import { Module } from '@nestjs/common'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { LoginThrottleService } from './login-throttle.service'
import { PasswordService } from './password/password.service'
import { SessionService } from './session/session.service'

@Module({
  imports: [UsersModule, OrganizationsModule],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, SessionService, LoginThrottleService],
  exports: [SessionService],
})
export class AuthModule {}
