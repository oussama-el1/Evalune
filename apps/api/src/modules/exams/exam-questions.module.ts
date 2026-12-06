// Owner: Member 2
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { QuestionsModule } from '../questions/questions.module'
import { DraftExamsController } from './draft-exams.controller'
import { DraftExamsService } from './draft-exams.service'
import { ExamQuestionsController } from './exam-questions.controller'
import { ExamQuestionsService } from './exam-questions.service'
import { ExamsModule } from './exams.module'

@Module({
  imports: [
    AccessControlModule, AuditModule, OrganizationsModule, NotificationsModule, QuestionsModule, ExamsModule,
    InvitationsModule, ExamSessionsModule,
  ],
  controllers: [ExamQuestionsController, DraftExamsController],
  providers: [ExamQuestionsService, DraftExamsService],
})
export class ExamQuestionsModule {}
