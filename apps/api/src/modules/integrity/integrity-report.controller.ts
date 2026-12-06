import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common'
import { IsIn, IsNumber, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator'
import { IntegrityDecisionType } from '@evalune/contracts'
import { ParseUuidPipe } from '../../common/validation/parse-uuid.pipe'
import { Roles } from '../access-control/decorators/roles.decorators'
import { RolesGuard } from '../access-control/guards/roles.guard'
import type { AuthContext } from '../access-control/auth-context'
import { CurrentAuth } from '../auth/session/current-user.decorator'
import { IntegrityReportService } from './integrity-report.service'

class RecordIntegrityDecisionDto {
  
  @IsIn(Object.values(IntegrityDecisionType))
  decision!: IntegrityDecisionType

  @ValidateIf((_body, value) => value !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(9999.99)
  penaltyPoints?: number

  @ValidateIf((_body, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  comment?: string

}

@Controller('attempts')
@UseGuards(RolesGuard)
@Roles('teacher')
export class IntegrityReportController
{
  constructor(private readonly reports: IntegrityReportService) {}

  @Get(':attemptId/integrity-report')
  read(@Param('attemptId', ParseUuidPipe) id: string, @CurrentAuth() auth: AuthContext)
  {
    return this.reports.read(id, auth.userId)
  }

  @Post(':attemptId/integrity-decision')
  @HttpCode(200)
  record(
    @Param('attemptId', ParseUuidPipe) id: string,
    @Body() body: RecordIntegrityDecisionDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    return this.reports.record(id, auth.userId, body)
  }

  @Post(':attemptId/integrity-cases/:caseId/escalate')
  @HttpCode(200)
  escalate(
    @Param('attemptId', ParseUuidPipe) attemptId: string,
    @Param('caseId', ParseUuidPipe) caseId: string,
    @CurrentAuth() auth: AuthContext,
  ) {
    return this.reports.escalate(attemptId, caseId, auth.userId)
  }
}
