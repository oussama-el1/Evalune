// Owner: Member 4
import { Module } from '@nestjs/common'
import { ExamsModule } from '../exams/exams.module';
import { LocationService } from './location.service';
import { AccessControlModule } from '../access-control/access-control.module';
import { LocationController } from './location.controller';
import { AttemptLocationController } from './attempt-location.controller';
import { IntegrityModule } from '../integrity/integrity.module';
import { AttemptTransitionsModule } from '../exam-sessions/attempt-transitions.module';
import { InvitationsModule } from '../invitations/invitations.module';

@Module({
  imports : [ExamsModule , AccessControlModule, IntegrityModule, AttemptTransitionsModule,  InvitationsModule,],
  controllers: [LocationController , AttemptLocationController],
  providers: [LocationService],
  exports: [LocationService],
})

export class LocationModule {}
