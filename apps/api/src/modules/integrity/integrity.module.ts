// Owner: Member 4
import { Module } from '@nestjs/common'
import { IntegrityService } from './integrity.service';
import { ExamsService } from '../exams/exams.service';
import { IntegrityController } from './integrity.controller';
import { ExamsModule } from '../exams/exams.module';
import { AccessControlModule } from '../access-control/access-control.module';
import { IntegrityAttemptsController } from './integrity-attempts.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module';

@Module({
  imports: [ExamsModule , AccessControlModule, NotificationsModule, ExamSessionsModule],
  controllers: [IntegrityController, IntegrityAttemptsController],
  providers: [IntegrityService],
  exports: [IntegrityService],
})
export class IntegrityModule {}
