// Owner: Member 4
import { Module } from '@nestjs/common'
import { IntegrityService } from './integrity.service';
import { ExamsService } from '../exams/exams.service';
import { IntegrityController } from './integrity.controller';
import { ExamsModule } from '../exams/exams.module';
import { AccessControlModule } from '../access-control/access-control.module';
import { IntegrityAttemptsController } from './integrity-attempts.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { AttemptTransitionsModule } from '../exam-sessions/attempt-transitions.module';
import { InvitationsModule } from '../invitations/invitations.module';
import { IntegrityReportController } from './integrity-report.controller'
import { IntegrityReportService } from './integrity-report.service'

@Module({
  imports: [ExamsModule , AccessControlModule, NotificationsModule, AttemptTransitionsModule, InvitationsModule],
  controllers: [IntegrityController, IntegrityAttemptsController, IntegrityReportController],
  providers: [IntegrityService, IntegrityReportService],
  exports: [IntegrityService],
})
export class IntegrityModule {}
