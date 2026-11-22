// Owner: Member 1
import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { ExamsModule } from '../exams/exams.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { UsersModule } from '../users/users.module'
import { ExamJoinController } from './exam-join.controller'
import { ExamJoinService } from './exam-join.service'
import { InvitationDeliveryService } from './invitation-delivery.service'
import { InvitationsService } from './invitations.service'

@Module({
  imports: [AuthModule, ExamsModule, NotificationsModule, OrganizationsModule, UsersModule],
  controllers: [ExamJoinController],
  providers: [ExamJoinService, InvitationDeliveryService, InvitationsService],
  exports: [InvitationsService],
})
export class InvitationsModule {}
