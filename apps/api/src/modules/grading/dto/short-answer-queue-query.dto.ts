// Owner: Member 3
import { Transform } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator'
import type { ShortAnswerQueueQuery, ShortAnswerReviewFilter } from '@evalune/contracts'

const filters = ['to_review', 'reviewed', 'all'] satisfies ShortAnswerReviewFilter[]

/** Only plain digits become numbers; anything else is left for validation to refuse. */
function parseInteger(value: unknown): unknown {
  return typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value
}

/** GET /exams/{examId}/grading/short-answers */
export class ShortAnswerQueueQueryDto implements ShortAnswerQueueQuery {
  @IsOptional()
  @IsUUID()
  questionId?: string

  @IsIn(filters)
  status: ShortAnswerReviewFilter = 'all'

  @Transform(({ value }) => parseInteger(value))
  @IsInt()
  @Min(0)
  @Max(100_000)
  offset = 0

  @Transform(({ value }) => parseInteger(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25
}
