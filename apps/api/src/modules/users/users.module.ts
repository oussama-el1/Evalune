// Owner: Member 1
import { Module } from '@nestjs/common'
import { FilesModule } from '../files/files.module'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'
import { AdminUsersService } from './admin-users.services'

@Module({
  imports: [FilesModule],
  controllers: [UsersController],
  providers: [AdminUsersService, UsersService],
  exports: [AdminUsersService, UsersService],
})
export class UsersModule { }
