// Owner: Member 1
import { Module } from '@nestjs/common'
import { PasswordService } from './password/password.service'

@Module({
  controllers: [],
  providers: [PasswordService],
  exports: [],
})
export class AuthModule {}
