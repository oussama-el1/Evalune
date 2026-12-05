// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { ExamsModule } from '../exams/exams.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { UsersModule } from '../users/users.module'
import { AnswerGradingController } from './answer-grading.controller'
import { ExamGradingController } from './exam-grading.controller'
import { GradingController } from './grading.controller'
import { GradingListener } from './grading.listener'
import { GradingService } from './grading.service'
import { PendingResultsExamStatus, RESULTS_EXAM_STATUS, ResultsPublicationService } from './results-publication.service'
import { ExamResultsController, ResultsController } from './results.controller'
import { ShortAnswerGradingService } from './short-answer-grading.service'
import { StudentResultsController } from './student-results.controller'
import { StudentResultsService } from './student-results.service'

@Module({
  // AccessControlModule brings the guards and OrganizationsModule; ExamsModule the exam access info;
  // UsersModule the student names (getSummaries); AiClientModule the AI service client and job queue;
  // NotificationsModule tells students their results are published (US-38).
  imports: [AccessControlModule, ExamsModule, UsersModule, AiClientModule, NotificationsModule],
  controllers: [
    GradingController,
    ExamGradingController,
    AnswerGradingController,
    ResultsController,
    ExamResultsController,
    StudentResultsController,
  ],
  providers: [
    GradingService,
    ShortAnswerGradingService,
    GradingListener,
    ResultsPublicationService,
    StudentResultsService,
    // TODO(Member 2, L2): when ExamsService.markResultsPublished exists, use
    //   { provide: RESULTS_EXAM_STATUS, useExisting: ExamsService }
    // and delete PendingResultsExamStatus (results-publication.service.ts).
    { provide: RESULTS_EXAM_STATUS, useClass: PendingResultsExamStatus },
  ],
  exports: [GradingService],
})
export class GradingModule {}
