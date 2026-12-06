// Owner: Member 3
// US-39: a student's own results (authorization-matrix: "Own, only after publication"; decision G12).
// Only reads: nothing changes for anyone, so there is no notification and no audit entry.
import { Controller, Get, Param, Res, StreamableFile, UseGuards } from '@nestjs/common'
import type { StudentResultDetail, StudentResultSummary } from '@evalune/contracts'
import type { Response } from 'express'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import { CurrentUser } from '../auth/session/current-user.decorator'
import type { SessionUser } from '../auth/session/session.types'
import { renderResultReport } from './result-report'
import { StudentResultsService } from './student-results.service'

@Controller('students/me/results')
@Roles('student')
@UseGuards(RolesGuard)
export class StudentResultsController {
  constructor(private readonly results: StudentResultsService) {}

  /** getStudentsMeResults */
  @Get()
  list(@CurrentUser() user: SessionUser): Promise<StudentResultSummary[]> {
    return this.results.list(user.userId)
  }

  /** getStudentsMeResultsByExamId: the state only, or the published score and corrections. */
  @Get(':examId')
  detail(@CurrentUser() user: SessionUser, @Param('examId', ParseUuidPipe) examId: string): Promise<StudentResultDetail> {
    return this.results.detail(user.userId, examId)
  }

  /** getStudentsMeResultsByExamIdReportPdf: 404 until the result is published. */
  @Get(':examId/report.pdf')
  async report(
    @CurrentUser() user: SessionUser,
    @Param('examId', ParseUuidPipe) examId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const detail = await this.results.publishedDetail(user.userId, examId)
    const pdf = await renderResultReport(detail)
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
    return new StreamableFile(pdf, {
      type: 'application/pdf',
      length: pdf.length,
      disposition: `attachment; filename="${reportFileName(detail.exam.title)}"`,
    })
  }
}

/** An ASCII-only file name, so the header never needs escaping: "result-biology-midterm.pdf". */
export function reportFileName(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `result-${slug || 'exam'}.pdf`
}
