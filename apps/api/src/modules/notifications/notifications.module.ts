// Owner: Member 1
import { Module } from '@nestjs/common'
import { LiveNotifications } from './live-notifications.service'
import { MailService } from './mail/mail.service'
import { NotificationsController } from './notifications.controller'
import { NotificationsService } from './notifications.service'

@Module({
  controllers: [NotificationsController],
  providers: [MailService, NotificationsService, LiveNotifications],
  exports: [MailService, NotificationsService],
})
export class NotificationsModule {}
