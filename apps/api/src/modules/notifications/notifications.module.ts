// Owner: Member 1
import { Module } from '@nestjs/common'
import { UsersModule } from '../users/users.module'
import { MailService } from './mail/mail.service'
import { NotificationsController } from './notifications.controller'
import { NotificationsService } from './notifications.service'
import { RealtimeService } from './realtime.service'
import { RealtimeGateway } from './realtime/realtime.gateway'

@Module({
  imports: [UsersModule],
  controllers: [NotificationsController],
  providers: [MailService, NotificationsService, RealtimeService, RealtimeGateway],
  exports: [MailService, NotificationsService, RealtimeService],
})
export class NotificationsModule {}
