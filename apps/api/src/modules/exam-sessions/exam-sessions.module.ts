// Owner: Member 2
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { ExamSessionsService } from './exam-sessions.service'
import { StudentExamsController } from './student-exams.controller'
import { StudentExamsService } from './student-exams.service'

@Module({
  imports: [ExamsModule, InvitationsModule, OrganizationsModule, UsersModule],
  controllers: [StudentExamsController],
  providers: [ExamSessionsService, StudentExamsService],
  exports: [ExamSessionsService],
})
export class ExamSessionsModule {}
