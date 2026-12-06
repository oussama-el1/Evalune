import { Body, Controller, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common'
import type { SaveImportedQuestionsResponse } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser as SignedIn } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { SaveImportedQuestionsDto } from './dto/save-imported-questions.dto'
import { ImportService } from './import.service'

@Controller()
@Roles('teacher')
@UseGuards(RolesGuard)
export class ImportController {
  constructor(private readonly imports: ImportService) {}

  /** Create the previewed questions in the bank and add them to the owner's draft exam, all or nothing. */
  @Post('exams/:examId/import-questions')
  @HttpCode(HttpStatus.CREATED)
  save(
    @SignedIn() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
    @Body() dto: SaveImportedQuestionsDto,
  ): Promise<SaveImportedQuestionsResponse> {
    return this.imports.saveQuestions(examId, user.userId, dto.saveId, dto.questions)
  }
}
