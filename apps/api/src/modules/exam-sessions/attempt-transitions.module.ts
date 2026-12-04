import { Module } from '@nestjs/common'
import { AuditModule } from '../access-control/audit.module'
import { ExamsModule } from '../exams/exams.module'
import { AttemptTransitionsService } from './attempt-transitions.service'

/** Integrity imports this module after integration; it does not import IntegrityModule. */
@Module({
  imports: [AuditModule, ExamsModule],
  providers: [AttemptTransitionsService],
  exports: [AttemptTransitionsService],
})
export class AttemptTransitionsModule {}
