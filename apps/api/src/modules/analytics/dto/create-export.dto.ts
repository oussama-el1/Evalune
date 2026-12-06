// Owner: Member 3
import { Type } from 'class-transformer'
import { IsIn, IsObject, IsOptional, ValidateNested } from 'class-validator'
import { AVAILABLE_EXPORT_FORMATS, type AvailableExportFormat, type CreateExportRequest } from '@evalune/contracts'
import { ExamAnalyticsFiltersDto } from './analytics-filters.dto'

/**
 * POST /exams/{examId}/exports. `json` and `xml` exist in the database for the "Data export and import" bonus
 * module but are not built (G13), so they are refused like any unknown format.
 */
export class CreateExportDto implements CreateExportRequest {
  @IsIn(AVAILABLE_EXPORT_FORMATS, { message: 'Choose pdf or csv. JSON and XML exports are not available yet.' })
  format!: AvailableExportFormat

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ExamAnalyticsFiltersDto)
  filters?: ExamAnalyticsFiltersDto
}
