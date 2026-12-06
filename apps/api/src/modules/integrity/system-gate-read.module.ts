import { Module } from '@nestjs/common'
import { SystemGateReadService } from './system-gate-read.service'

@Module({ providers: [SystemGateReadService], exports: [SystemGateReadService] })
export class SystemGateReadModule {}
