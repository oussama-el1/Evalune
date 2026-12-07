// Owner: Member 3
import { Transform } from 'class-transformer'
import {
  IsIn,
  IsUUID,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator'
import type { AnalyticsAttemptScope, AnalyticsIndexFilters, ExamAnalyticsFilters, PlatformStatisticsFilters } from '@evalune/contracts'

const SCOPES = ['all', 'exclude_flagged', 'include_cancelled'] satisfies AnalyticsAttemptScope[]
const DATE = /^\d{4}-\d{2}-\d{2}$/
const trimOrUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? (value.trim() === '' ? undefined : value.trim()) : value

/** A real calendar day (2026-02-30 is refused), written `YYYY-MM-DD`. */
@ValidatorConstraint({ name: 'calendarDate' })
class CalendarDate implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string' || !DATE.test(value)) return false
    const date = new Date(`${value}T00:00:00.000Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  }
  defaultMessage(): string {
    return 'Use a date written YYYY-MM-DD.'
  }
}

@ValidatorConstraint({ name: 'notBeforeFrom' })
class NotBeforeFrom implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const from = (args.object as { from?: unknown }).from
    return typeof value !== 'string' || typeof from !== 'string' || from <= value
  }
  defaultMessage(): string {
    return 'The end date must be on or after the start date.'
  }
}

/** GET /analytics/exams. Dates are inclusive, on the exam's start (UTC). */
export class AnalyticsIndexFiltersDto implements AnalyticsIndexFilters {
  @Transform(trimOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(120)
  group?: string

  @Transform(trimOrUndefined)
  @IsOptional()
  @Validate(CalendarDate)
  from?: string

  @Transform(trimOrUndefined)
  @IsOptional()
  @Validate(CalendarDate)
  @Validate(NotBeforeFrom)
  to?: string
}

/** GET /analytics/exams: the filters plus the organization the list is limited to. */
export class AnalyticsIndexQueryDto extends AnalyticsIndexFiltersDto {
  @IsOptional()
  @IsUUID()
  organizationId?: string
}

/** GET /exams/{examId}/analytics, and the `filters` of an export. */
export class ExamAnalyticsFiltersDto extends AnalyticsIndexFiltersDto implements ExamAnalyticsFilters {
  @Transform(trimOrUndefined)
  @IsOptional()
  @IsIn(SCOPES, { message: `Use one of: ${SCOPES.join(', ')}.` })
  attempts?: AnalyticsAttemptScope
}

/** GET /admin/statistics: an inclusive date range (default: the last 6 months). */
export class PlatformStatisticsFiltersDto implements PlatformStatisticsFilters {
  @Transform(trimOrUndefined)
  @IsOptional()
  @Validate(CalendarDate)
  from?: string

  @Transform(trimOrUndefined)
  @IsOptional()
  @Validate(CalendarDate)
  @Validate(NotBeforeFrom)
  to?: string
}
