import { Module } from '@nestjs/common'
import { PrismaModule } from '../../../prisma/prisma.module'
import { AccessControlModule } from '../../access-control/access-control.module'
import { ExamSessionsModule } from '../../exam-sessions/exam-sessions.module'
import { InvitationsModule } from '../../invitations/invitations.module'
import { OrganizationsModule } from '../../organizations/organizations.module'
import { UsersModule } from '../../users/users.module'
import { TeacherExamsIndexController } from './teacher-exams-index.controller'
import { TeacherExamsIndexService } from './teacher-exams-index.service'

@Module({
  imports: [AccessControlModule, ExamSessionsModule, InvitationsModule, OrganizationsModule, UsersModule, PrismaModule],
  controllers: [TeacherExamsIndexController],
  providers: [TeacherExamsIndexService],
})
export class TeacherExamsIndexModule {}
