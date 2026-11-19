// Owner: Member 4
import { Module } from '@nestjs/common'
import { IntegrityService } from './integrity.service';
import { ExamsService } from '../exams/exams.service';
import { IntegrityController } from './integrity.controller';
import { ExamsModule } from '../exams/exams.module';
import { AccessControlModule } from '../access-control/access-control.module';

@Module({
  imports: [ExamsModule , AccessControlModule],
  controllers: [IntegrityController],
  providers: [IntegrityService],
  exports: [IntegrityService],
})
export class IntegrityModule {}
