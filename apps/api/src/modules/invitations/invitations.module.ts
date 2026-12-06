// Owner: Member 1
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuthModule } from '../auth/auth.module'
import { ExamsModule } from '../exams/exams.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { ContactsModule } from '../users/contacts/contacts.module'
import { UsersModule } from '../users/users.module'
import { ExamInvitationsController } from './exam-invitations.controller'
import { ExamInvitationsService } from './exam-invitations.service'
import { ExamJoinController } from './exam-join.controller'
import { ExamJoinService } from './exam-join.service'
import { InvitationDeliveryService } from './invitation-delivery.service'
import { InvitationsService } from './invitations.service'
import { JoinLinkService } from './join-link.service'

@Module({
  imports: [AccessControlModule, AuthModule, ContactsModule, ExamsModule, NotificationsModule, OrganizationsModule, UsersModule],
  controllers: [ExamInvitationsController, ExamJoinController],
  providers: [
    ExamInvitationsService,
    ExamJoinService,
    InvitationDeliveryService,
    InvitationsService,
    JoinLinkService,
  ],
  exports: [InvitationsService],
})
export class InvitationsModule {}
