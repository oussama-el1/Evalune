// Owner: Member 4
import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { AuthModule } from '../auth/auth.module'
import { UsersModule } from '../users/users.module'
import { AuthGuard } from './guards/auth.guard'

@Module({
  imports: [AuthModule, UsersModule],
  controllers: [],
  providers: [{ provide: APP_GUARD, useClass: AuthGuard }],
  exports: [],
})
export class AccessControlModule {}
