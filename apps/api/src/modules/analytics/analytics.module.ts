// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AiClientModule } from '../ai-client/ai-client.module'
import { ExamSessionsModule } from '../exam-sessions/exam-sessions.module'
import { ExamsModule } from '../exams/exams.module'
import { FilesModule } from '../files/files.module'
import { GradingDataService } from '../grading/grading-data'
import { InvitationsModule } from '../invitations/invitations.module'
import { UsersModule } from '../users/users.module'
import { AnalyticsController, ExamAnalyticsController, ExportsController } from './analytics.controller'
import { AnalyticsService } from './analytics.service'
import { ExportCleanupService } from './export-cleanup.service'
import { EXPORT_FILE_STORE, PendingExportFileStore } from './export-file-store'
import { ExportsService } from './exports.service'

/**
 * US-40 statistics and exports (decisions G6, G13). AccessControlModule brings the guards and the audit log;
 * ExamsModule the exam access info for ExamOwnerGuard and the frozen questions; ExamSessionsModule the answers;
 * InvitationsModule the student counts; GradingDataService (Member 3) reads the frozen questions; UsersModule the student names and emails (getSummaries);
 * FilesModule the download links and deletion; AiClientModule the shared Redis job queue (queue `export`).
 */
@Module({
  imports: [AccessControlModule, ExamsModule, ExamSessionsModule, InvitationsModule, UsersModule, FilesModule, AiClientModule],
  controllers: [AnalyticsController, ExamAnalyticsController, ExportsController],
  providers: [
    AnalyticsService,
    GradingDataService,
    ExportsService,
    ExportCleanupService,
    // TODO(Member 1, G6): when FilesService.createGenerated exists, use
    //   { provide: EXPORT_FILE_STORE, useExisting: FilesService }
    // and delete PendingExportFileStore (export-file-store.ts).
    { provide: EXPORT_FILE_STORE, useClass: PendingExportFileStore },
  ],
  // AnalyticsService.platformStatistics() is for Member 4's GET /admin/statistics.
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
