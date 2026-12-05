// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module'
import { ExamsModule } from '../exams/exams.module'
import { IntegrityModule } from '../integrity/integrity.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { UsersModule } from '../users/users.module'
import { AnswerGradingController } from './answer-grading.controller'
import { ExamGradingController } from './exam-grading.controller'
import { GradingController } from './grading.controller'
import { GradingDataService } from './grading-data'
import { GradingListener } from './grading.listener'
import { GradingService } from './grading.service'
import { ExamSimilarAnswersController, SimilarityPairsController } from './similar-answers.controller'
import { SimilarAnswersService } from './similar-answers.service'
import { ShortAnswerGradingService } from './short-answer-grading.service'

@Module({
  // Other modules' data only through their services: Exams (exam, frozen questions), ExamSessions (answers,
  // attempts), Invitations (eligible count), Integrity (open cases), Users (names), Organizations (via AccessControl).
  // AiClientModule: the AI service client and job queue.
  // TODO(Member 4, S5): SimilarAnswersService.escalate needs IntegrityService.openCase, which does not exist yet.
  imports: [AccessControlModule, ExamsModule, ExamSessionsModule, InvitationsModule, IntegrityModule, UsersModule, AiClientModule],
  controllers: [
    GradingController,
    ExamGradingController,
    AnswerGradingController,
    ExamSimilarAnswersController,
    SimilarityPairsController,
  ],
  providers: [GradingDataService, GradingService, ShortAnswerGradingService, SimilarAnswersService, GradingListener],
  exports: [GradingService],
})
export class GradingModule {}
