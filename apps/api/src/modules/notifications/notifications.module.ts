// Owner: Member 1
import { Module } from '@nestjs/common'
import { MailService } from './mail/mail.service'

@Module({
  controllers: [],
  providers: [MailService],
  exports: [MailService],
})
export class NotificationsModule {}
