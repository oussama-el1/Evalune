// Owner: Member 2
import { Module } from '@nestjs/common'
import { PrismaModule } from '../../prisma/prisma.module'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { AttemptTransitionsModule } from './attempt-transitions.module'
import { AttemptSubmissionService } from './attempt-submission.service'
import { IntegrityModule } from '../integrity/integrity.module'
import { EXAM_CONNECTION_OWNERSHIP } from './attempt-connection-proof'
import { AttemptConnectionsGateway } from './attempt-connections.gateway'
import { AttemptConnectionStateService } from './attempt-connection-state.service'
import { ExamsModule } from '../exams/exams.module'
import { FilesModule } from '../files/files.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { ExamSessionsService } from './exam-sessions.service'
import { ExamSessionsController } from './exam-sessions.controller'
import { StudentExamsController } from './student-exams.controller'
import { StudentExamsService } from './student-exams.service'
import { LocationGateReadModule } from '../location/location-gate-read.module'
import { SystemGateReadModule } from '../integrity/system-gate-read.module'

@Module({
  imports: [AttemptTransitionsModule, IntegrityModule, PrismaModule, AccessControlModule, AuditModule, ExamsModule, FilesModule,
    InvitationsModule, SystemGateReadModule, LocationGateReadModule, OrganizationsModule, UsersModule],
  controllers: [StudentExamsController, ExamSessionsController],
  providers: [AttemptSubmissionService, AttemptConnectionStateService, AttemptConnectionsGateway,
    { provide: EXAM_CONNECTION_OWNERSHIP, useExisting: AttemptConnectionsGateway }, ExamSessionsService, StudentExamsService],
  exports: [ExamSessionsService],
})
export class ExamSessionsModule {}
