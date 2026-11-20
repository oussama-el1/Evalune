// Owner: Member 1
import { Module } from '@nestjs/common'
import { FilesModule } from '../../files/files.module'
import { NotificationsModule } from '../../notifications/notifications.module'
import { ContactsController } from './contacts.controller'
import { ContactsService } from './contacts.service'

/**
 * Contacts, contact requests and presence.
 */
@Module({
  imports: [FilesModule, NotificationsModule],
  controllers: [ContactsController],
  providers: [ContactsService],
})
export class ContactsModule {}
