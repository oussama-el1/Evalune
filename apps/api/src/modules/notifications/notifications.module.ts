// Owner: Member 1
import { Module } from '@nestjs/common'
import { UsersModule } from '../users/users.module'
import { AppLinksService } from './mail/app-links.service'
import { MailService } from './mail/mail.service'
import { NotificationsController } from './notifications.controller'
import { NotificationsService } from './notifications.service'
import { RealtimeService } from './realtime.service'
import { RealtimeGateway } from './realtime/realtime.gateway'

@Module({
  imports: [UsersModule],
  controllers: [NotificationsController],
  providers: [AppLinksService, MailService, NotificationsService, RealtimeService, RealtimeGateway],
  exports: [AppLinksService, MailService, NotificationsService, RealtimeService],
})
export class NotificationsModule {}
