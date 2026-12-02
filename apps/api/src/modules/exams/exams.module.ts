// Owner: Member 2
import { Module } from '@nestjs/common'
import { AuditModule } from '../access-control/audit.module'
import { PrismaModule } from '../../prisma/prisma.module'
import { ExamsService } from './exams.service'

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
