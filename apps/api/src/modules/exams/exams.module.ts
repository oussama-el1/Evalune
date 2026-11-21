// Owner: Member 2
import { Module } from '@nestjs/common'
import { PrismaModule } from '../../prisma/prisma.module'
import { ExamsService } from './exams.service'

@Module({
  imports: [PrismaModule],
  controllers: [],
  providers: [ExamsService],
  exports: [ExamsService],
})
export class ExamsModule {}
