// Owner: Member 4
import { Module } from '@nestjs/common'
import { IntegrityService } from './integrity.service';
import { InvitationsModule } from '../invitations/invitations.module'
import { IntegrityController } from './integrity.controller';
import { ExamsModule } from '../exams/exams.module';
import { AccessControlModule } from '../access-control/access-control.module';
import { IntegrityAttemptsController } from './integrity-attempts.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { AttemptTransitionsModule } from '../exam-sessions/attempt-transitions.module';

@Module({
  imports: [ExamsModule , AccessControlModule, NotificationsModule, AttemptTransitionsModule, InvitationsModule],
  controllers: [IntegrityController, IntegrityAttemptsController],
  providers: [IntegrityService],
  exports: [IntegrityService],
})
export class IntegrityModule {}
