// Owner: Member 4
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module';
import { LocationService } from './location.service';
import { AccessControlModule } from '../access-control/access-control.module';
import { LocationController } from './location.controller';
import { AttemptLocationController } from './attempt-location.controller';

@Module({
  imports : [ExamsModule , AccessControlModule] ,
  controllers: [LocationController , AttemptLocationController],
  providers: [LocationService],
  exports: [LocationService],
})

export class LocationModule {}
