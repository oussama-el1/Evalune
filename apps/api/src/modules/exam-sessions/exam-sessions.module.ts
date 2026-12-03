// Owner: Member 2
import { Module } from '@nestjs/common'
import { ExamSessionsService } from './exam-sessions.service'

@Module({
  controllers: [],
  providers: [ExamSessionsService],
  exports: [ExamSessionsService],
})
export class ExamSessionsModule {}
