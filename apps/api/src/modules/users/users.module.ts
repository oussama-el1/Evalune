// Owner: Member 1
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module'
import { FilesModule } from '../files/files.module'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'
import { AdminUsersService } from './admin-users.services'

@Module({
  imports: [FilesModule, ExamsModule],
  controllers: [UsersController],
  providers: [AdminUsersService, UsersService],
  exports: [AdminUsersService, UsersService],
})
export class UsersModule { }
