import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { EventEmitterModule } from '@nestjs/event-emitter'
import { PrismaModule } from './prisma/prisma.module'
import { RedisModule } from './redis/redis.module'
import { AuthModule } from './modules/auth/auth.module'
import { UsersModule } from './modules/users/users.module'
import { ContactsModule } from './modules/users/contacts/contacts.module'
import { OrganizationsModule } from './modules/organizations/organizations.module'
import { InvitationsModule } from './modules/invitations/invitations.module'
import { NotificationsModule } from './modules/notifications/notifications.module'
import { FilesModule } from './modules/files/files.module'
import { QuestionsModule } from './modules/questions/questions.module'
import { ExamsModule } from './modules/exams/exams.module'
import { TeacherExamsIndexModule } from './modules/exams/teacher-exams-index/teacher-exams-index.module'
import { ExamQuestionsModule } from './modules/exams/exam-questions.module'
import { ExamPublicationModule } from './modules/exams/exam-publication.module'
import { ExamSessionsModule } from './modules/exam-sessions/exam-sessions.module'
import { ImportModule } from './modules/import/import.module'
import { GradingModule } from './modules/grading/grading.module'
import { AnalyticsModule } from './modules/analytics/analytics.module'
import { AiClientModule } from './modules/ai-client/ai-client.module'
import { AccessControlModule } from './modules/access-control/access-control.module'
import { IntegrityModule } from './modules/integrity/integrity.module'
import { LocationModule } from './modules/location/location.module'

import { APP_GUARD } from '@nestjs/core';
import { AuditModule } from './modules/access-control/audit.module'
import { AuthGuard } from './modules/access-control/guards/auth.guard'

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['apps/api/.env', '.env'],
    }),
    PrismaModule,
    RedisModule,
    AuditModule,

    // Member 1
    AuthModule, UsersModule, ContactsModule, OrganizationsModule, InvitationsModule, NotificationsModule, FilesModule,
    // Member 2
    QuestionsModule, ExamsModule, ExamQuestionsModule, ExamPublicationModule, ExamSessionsModule, TeacherExamsIndexModule,
    // Member 3
    ImportModule, GradingModule, AnalyticsModule, AiClientModule,
    // Member 4
    AccessControlModule, IntegrityModule, LocationModule,
  ],
  providers :[
    {
      provide : APP_GUARD,
      useClass : AuthGuard
    }
  ]
})
export class AppModule {}
