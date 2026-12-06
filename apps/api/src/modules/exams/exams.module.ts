// Owner: Member 2
import { Module } from '@nestjs/common'
import { AuditModule } from '../access-control/audit.module'
import { PrismaModule } from '../../prisma/prisma.module'
import { ExamsService } from './exams.service'
import { ExamLifecycleService } from './exam-lifecycle.service'

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [],
  providers: [ExamsService, ExamLifecycleService],
  exports: [ExamsService, ExamLifecycleService],
})
export class ExamsModule {}
