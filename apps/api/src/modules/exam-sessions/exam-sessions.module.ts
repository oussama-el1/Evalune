// Owner: Member 2
import { Module } from '@nestjs/common'
import { ExamSessionsService } from './exam-sessions.service'
import { ExamSessionsController } from './exam-sessions.controller'
import { PrismaModule } from '../../prisma/prisma.module'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { ExamsModule } from '../exams/exams.module'
import { IntegrityModule } from '../integrity/integrity.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { LocationModule } from '../location/location.module'
import { OrganizationsModule } from '../organizations/organizations.module'

@Module({
  imports: [PrismaModule, AccessControlModule, AuditModule, ExamsModule, IntegrityModule,
    InvitationsModule, LocationModule, OrganizationsModule],
  controllers: [ExamSessionsController],
  providers: [ExamSessionsService],
  exports: [ExamSessionsService],
})
export class ExamSessionsModule {}
