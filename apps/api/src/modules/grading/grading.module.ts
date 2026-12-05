// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { ExamsModule } from '../exams/exams.module'
import { UsersModule } from '../users/users.module'
import { AnswerGradingController } from './answer-grading.controller'
import { ExamGradingController } from './exam-grading.controller'
import { GradingController } from './grading.controller'
import { GradingListener } from './grading.listener'
import { GradingService } from './grading.service'
import { ExamSimilarAnswersController, SimilarityPairsController } from './similar-answers.controller'
import { SimilarAnswersService } from './similar-answers.service'
import { ShortAnswerGradingService } from './short-answer-grading.service'

@Module({
  // AccessControlModule brings the guards and OrganizationsModule; ExamsModule the exam access info;
  // UsersModule the student names (getSummaries); AiClientModule the AI service client and job queue.
  imports: [AccessControlModule, ExamsModule, UsersModule, AiClientModule],
  // TODO(Member 4, S5): add IntegrityModule here when IntegrityService.openCase exists (SimilarAnswersService.escalate).
  controllers: [
    GradingController,
    ExamGradingController,
    AnswerGradingController,
    ExamSimilarAnswersController,
    SimilarityPairsController,
  ],
  providers: [GradingService, ShortAnswerGradingService, SimilarAnswersService, GradingListener],
  exports: [GradingService],
})
export class GradingModule {}
