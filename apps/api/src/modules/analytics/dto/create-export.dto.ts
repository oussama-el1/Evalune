// Owner: Member 3
import { Type } from 'class-transformer'
import { IsIn, IsObject, IsOptional, ValidateNested } from 'class-validator'
import { AVAILABLE_EXPORT_FORMATS, type AvailableExportFormat, type CreateExportRequest } from '@evalune/contracts'
import { ExamAnalyticsFiltersDto } from './analytics-filters.dto'

/** POST /exams/{examId}/exports (G13). */
export class CreateExportDto implements CreateExportRequest {
  @IsIn(AVAILABLE_EXPORT_FORMATS, { message: 'Choose pdf or csv.' })
  format!: AvailableExportFormat

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExamAnalyticsFiltersDto)
  filters?: ExamAnalyticsFiltersDto
}
