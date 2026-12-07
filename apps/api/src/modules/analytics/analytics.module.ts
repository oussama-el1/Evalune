// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { AuthModule } from '../auth/auth.module'
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module'
import { ExamsModule } from '../exams/exams.module'
import { FilesModule } from '../files/files.module'
import { FilesService } from '../files/files.service'
import { IntegrityModule } from '../integrity/integrity.module'
import { GradingDataService } from '../grading/grading-data'
import { InvitationsModule } from '../invitations/invitations.module'
import { UsersModule } from '../users/users.module'
import { AdminStatisticsController, AnalyticsController, AnalyticsLiveController, ExamAnalyticsController, ExportsController } from './analytics.controller'
import { AnalyticsLiveService } from './analytics-live.service'
import { AnalyticsService } from './analytics.service'
import { ExportCleanupService } from './export-cleanup.service'
import { EXPORT_FILE_STORE } from './export-file-store'
import { ExportsService } from './exports.service'

/**
 * US-40 statistics and exports (decisions G6, G13). AccessControlModule brings the guards and the audit log;
 * ExamsModule the exam access info for ExamOwnerGuard and the frozen questions; ExamSessionsModule the answers;
 * InvitationsModule the student counts; GradingDataService (Member 3) reads the frozen questions; UsersModule the student names and emails (getSummaries);
 * FilesModule the download links and deletion; AiClientModule the shared Redis job queue (queue `export`).
 */
@Module({
  imports: [AccessControlModule, AuthModule, ExamsModule, ExamSessionsModule, InvitationsModule, UsersModule, FilesModule, AiClientModule, IntegrityModule],
  controllers: [AnalyticsController, ExamAnalyticsController, ExportsController, AnalyticsLiveController, AdminStatisticsController],
  providers: [
    AnalyticsService,
    AnalyticsLiveService,
    GradingDataService,
    ExportsService,
    ExportCleanupService,
    { provide: EXPORT_FILE_STORE, useExisting: FilesService },
  ],
  // platformStatistics() also serves GET /admin/statistics (AdminStatisticsController, here to avoid a cycle).
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
