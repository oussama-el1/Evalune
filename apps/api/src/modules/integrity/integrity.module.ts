import { LocationGateReadModule } from '../location/location-gate-read.module'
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
import { IntegrityReportController } from './integrity-report.controller'
import { IntegrityReportService } from './integrity-report.service'
import { IntegrityReviewController } from './integrity-review.controller'
import { IntegrityReviewService } from './integrity-review.service'
import { UsersModule } from '../users/users.module'

import { IntegrityRequestLimit } from './integrity-request-limit.service'
@Module({
  imports: [LocationGateReadModule, ExamsModule , AccessControlModule, NotificationsModule, AttemptTransitionsModule, InvitationsModule, UsersModule],
  controllers: [IntegrityController, IntegrityAttemptsController, IntegrityReportController, IntegrityReviewController],
  providers: [IntegrityService, IntegrityReportService, IntegrityReviewService, IntegrityRequestLimit],
  exports: [IntegrityService],
})
export class IntegrityModule {}
