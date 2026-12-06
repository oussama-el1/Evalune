// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { ExamsModule } from '../exams/exams.module'
import { QuestionsModule } from '../questions/questions.module'
import { ImportController } from './import.controller'
import { ImportService } from './import.service'

@Module({
  imports: [AccessControlModule, ExamsModule, QuestionsModule],
  controllers: [ImportController],
  providers: [ImportService],
  exports: [],
})
export class ImportModule {}
