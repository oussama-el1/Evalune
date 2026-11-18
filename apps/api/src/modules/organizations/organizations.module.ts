// Owner: Member 1
import { Module } from '@nestjs/common'
import { NotificationsModule } from '../notifications/notifications.module'
import { UsersModule } from '../users/users.module'
import { OrganizationInvitationsService } from './organization-invitations.service'
import { OrganizationsController } from './organizations.controller'
import { OrganizationsService } from './organizations.service'

@Module({
  imports: [UsersModule, NotificationsModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, OrganizationInvitationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
