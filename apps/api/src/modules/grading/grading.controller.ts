import { Controller, Get, UseGuards } from '@nestjs/common'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { GradingService } from './grading.service'

@Controller('grading')
@Roles('teacher')
@UseGuards(RolesGuard)
export class GradingController {
  constructor(private readonly grading: GradingService) {}

  @Get('exams')
  listExams(@CurrentUser() user: SessionUser) {
    return this.grading.listExams(user.userId)
  }
}
