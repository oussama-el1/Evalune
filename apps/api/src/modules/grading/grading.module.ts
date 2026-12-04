// Owner: Member 3
import { Module } from '@nestjs/common'
import { AccessControlModule } from '../access-control/access-control.module'
import { GradingController } from './grading.controller'
import { GradingService } from './grading.service'

@Module({
  imports: [AccessControlModule],
  controllers: [GradingController],
  providers: [GradingService],
})
export class GradingModule {}
