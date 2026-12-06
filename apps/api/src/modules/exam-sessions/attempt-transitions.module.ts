import { Module } from '@nestjs/common'
import { AuditModule } from '../access-control/audit.module'
import { ExamsModule } from '../exams/exams.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { AttemptTransitionsService } from './attempt-transitions.service'

/** Integrity imports this module after integration; it does not import IntegrityModule. */
@Module({
  imports: [AuditModule, ExamsModule, OrganizationsModule, InvitationsModule],
  providers: [AttemptTransitionsService],
  exports: [AttemptTransitionsService],
})
export class AttemptTransitionsModule {}
