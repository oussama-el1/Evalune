// Owner: Member 3
import { IsIn } from 'class-validator'
import type { SimilarAnswersQuery, SimilarAnswersStatusFilter } from '@evalune/contracts'

const filters = ['open', 'dismissed', 'escalated', 'all'] satisfies SimilarAnswersStatusFilter[]

/** GET /exams/{examId}/similar-answers */
export class SimilarAnswersQueryDto implements SimilarAnswersQuery {
  @IsIn(filters)
  status: SimilarAnswersStatusFilter = 'open'
}
