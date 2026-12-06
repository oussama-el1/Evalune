// Owner: Member 2
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { AuditModule } from '../access-control/audit.module'
import { FilesModule } from '../files/files.module'
import { OrganizationsModule } from '../organizations/organizations.module'
import { QuestionTagCursor } from './question-tag-cursor'
import { QuestionsController } from './questions.controller'
import { QuestionsService } from './questions.service'

@Module({
  imports: [AccessControlModule, AuditModule, FilesModule, OrganizationsModule],
  controllers: [QuestionsController],
  providers: [QuestionsService, QuestionTagCursor],
  exports: [QuestionsService],
})
export class QuestionsModule {}
