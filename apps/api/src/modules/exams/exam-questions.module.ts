// Owner: Member 2
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { QuestionsModule } from '../questions/questions.module'
import { ExamQuestionsController } from './exam-questions.controller'
import { ExamQuestionsService } from './exam-questions.service'

@Module({
  imports: [AccessControlModule, AuditModule, OrganizationsModule, QuestionsModule],
  controllers: [ExamQuestionsController],
  providers: [ExamQuestionsService],
})
export class ExamQuestionsModule {}
