// Owner: Member 1
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { UsersModule } from '../users/users.module'
import { OrganizationInvitationsController } from './organization-invitations.controller'
import { OrganizationInvitationsService } from './organization-invitations.service'
import { OrganizationMembersService } from './organization-members.service'
import { OrganizationsController } from './organizations.controller'
import { OrganizationsService } from './organizations.service'

@Module({
  imports: [UsersModule, NotificationsModule, ExamsModule],
  controllers: [OrganizationsController, OrganizationInvitationsController],
  providers: [OrganizationsService, OrganizationInvitationsService, OrganizationMembersService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
