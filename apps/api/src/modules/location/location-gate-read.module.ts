import { Module } from '@nestjs/common'
import { LocationGateReadService } from './location-gate-read.service'

@Module({ providers: [LocationGateReadService], exports: [LocationGateReadService] })
export class LocationGateReadModule {}
