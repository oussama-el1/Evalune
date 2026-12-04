// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { ExamsModule } from '../exams/exams.module'
import { ExamGradingController } from './exam-grading.controller'
import { GradingController } from './grading.controller'
import { GradingListener } from './grading.listener'
import { GradingService } from './grading.service'

@Module({
  // AccessControlModule brings the guards and OrganizationsModule; ExamsModule the exam access info.
  imports: [AccessControlModule, ExamsModule],
  controllers: [GradingController, ExamGradingController],
  providers: [GradingService, GradingListener],
  exports: [GradingService],
})
export class GradingModule {}
