import { Module } from '@nestjs/common'
import { PrismaModule } from '../../prisma/prisma.module'
import { AuditModule } from '../access-control/audit.module'
import { AccessControlModule } from '../access-control/access-control.module'
import { FilesModule } from '../files/files.module'
import { IntegrityModule } from '../integrity/integrity.module'
import { InvitationsModule } from '../invitations/invitations.module'
import { LocationModule } from '../location/location.module'
import { NotificationsModule } from '../notifications/notifications.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { QuestionsModule } from '../questions/questions.module'
import { ExamPublicationController } from './exam-publication.controller'
import { ExamPublicationService } from './exam-publication.service'

@Module({
  imports: [PrismaModule, AuditModule, AccessControlModule, FilesModule, IntegrityModule,
    InvitationsModule, LocationModule, NotificationsModule, OrganizationsModule, QuestionsModule],
  controllers: [ExamPublicationController],
  providers: [ExamPublicationService],
})
export class ExamPublicationModule {}
