// Owner: Member 2
import { Module } from '@nestjs/common'
import { ExamsService } from './exams.service'

@Module({
  controllers: [],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
