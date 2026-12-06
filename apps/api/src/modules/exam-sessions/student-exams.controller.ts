// Owner: Member 2
import { Controller, Get, UseGuards } from '@nestjs/common'
import type { StudentExamList } from '@evalune/contracts'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { StudentExamsService } from './student-exams.service'

@Controller('students/me/exams')
@Roles('student')
@UseGuards(RolesGuard)
export class StudentExamsController {
  constructor(private readonly studentExams: StudentExamsService) {}

  /** getStudentsMeExams */
  @Get()
  list(@SignedIn() user: SessionUser): Promise<StudentExamList> {
    return this.studentExams.list(user.userId)
  }
}
