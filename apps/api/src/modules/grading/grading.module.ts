// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module'
import { ExamsModule } from '../exams/exams.module'
import { IntegrityModule } from '../integrity/integrity.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { UsersModule } from '../users/users.module'
import { AnswerGradingController } from './answer-grading.controller'
import { ExamGradingController } from './exam-grading.controller'
import { GradingController } from './grading.controller'
import { GradingDataService } from './grading-data'
import { GradingListener } from './grading.listener'
import { GradingService } from './grading.service'
import { ExamSimilarAnswersController, SimilarityPairsController } from './similar-answers.controller'
import { SimilarAnswersService } from './similar-answers.service'
import { PendingResultsExamStatus, RESULTS_EXAM_STATUS, ResultsPublicationService } from './results-publication.service'
import { ExamResultsController, ResultsController } from './results.controller'
import { ShortAnswerGradingService } from './short-answer-grading.service'
import { StudentResultsController } from './student-results.controller'
import { StudentResultsService } from './student-results.service'

@Module({
  // Other modules' data only through their services: Exams (exam, frozen questions), ExamSessions (answers,
  // attempts), Invitations (eligible count), Integrity (open cases), Users (names), Organizations (via AccessControl).
  // AiClientModule: the AI service client and job queue. NotificationsModule tells students their results are
  // published (US-38).
  // TODO(Member 4, S5): SimilarAnswersService.escalate needs IntegrityService.openCase, which does not exist yet.
  imports: [
    AccessControlModule,
    ExamsModule,
    ExamSessionsModule,
    InvitationsModule,
    IntegrityModule,
    UsersModule,
    AiClientModule,
    NotificationsModule,
  ],
  controllers: [
    GradingController,
    ExamGradingController,
    AnswerGradingController,
    ExamSimilarAnswersController,
    SimilarityPairsController,
    ResultsController,
    ExamResultsController,
    StudentResultsController,
  ],
  providers: [
    GradingDataService,
    GradingService,
    ShortAnswerGradingService,
    SimilarAnswersService,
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
