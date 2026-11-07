// Owner: Member 1
import { Module } from '@nestjs/common'
import { PasswordService } from './password/password.service'
import { SessionService } from './session/session.service'

@Module({
  controllers: [],
  providers: [PasswordService, SessionService],
  exports: [SessionService],
})
export class AuthModule {}
