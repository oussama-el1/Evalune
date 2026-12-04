// Owner: Member 2
import { Module } from '@nestjs/common'
import { PrismaModule } from '../../prisma/prisma.module'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { ExamsModule } from '../exams/exams.module'
import { FilesModule } from '../files/files.module'
import { IntegrityModule } from '../integrity/integrity.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { LocationModule } from '../location/location.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { ExamSessionsService } from './exam-sessions.service'
import { ExamSessionsController } from './exam-sessions.controller'
import { StudentExamsController } from './student-exams.controller'
import { StudentExamsService } from './student-exams.service'
import { AttemptTransitionsModule } from './attempt-transitions.module'

@Module({
  imports: [PrismaModule, AccessControlModule, AuditModule, ExamsModule, FilesModule, IntegrityModule, AttemptTransitionsModule,
    InvitationsModule, LocationModule, OrganizationsModule, UsersModule],
  controllers: [ExamSessionsController, StudentExamsController],
  providers: [ExamSessionsService, StudentExamsService],
  exports: [ExamSessionsService, AttemptTransitionsModule],
})
export class ExamSessionsModule {}
