// Owner: Member 2
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { StudentExamsController } from './student-exams.controller'
import { StudentExamsService } from './student-exams.service'

@Module({
  imports: [ExamsModule, InvitationsModule, OrganizationsModule, UsersModule],
  controllers: [StudentExamsController],
  providers: [StudentExamsService],
  exports: [],
})
export class ExamSessionsModule {}
