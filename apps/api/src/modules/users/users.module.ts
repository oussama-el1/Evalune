// Owner: Member 1
import { Module } from '@nestjs/common'
import { FilesModule } from '../files/files.module'
import { ContactsController } from './contacts/contacts.controller'
import { ContactsService } from './contacts/contacts.service'
import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [FilesModule],
  controllers: [UsersController, ContactsController],
  providers: [UsersService, ContactsService],
  exports: [UsersService],
})
export class UsersModule {}
