import { ArrayUnique, IsArray, IsUUID } from 'class-validator'
import type { ReplaceExamQuestionsRequest } from '@evalune/contracts'

/** Runtime shape validation for complete replacement of a draft exam's ordered question selection. */
export class ReplaceExamQuestionsDto implements ReplaceExamQuestionsRequest {
  @IsArray({ message: 'Question ids must be an array.' })
  @IsUUID('all', { each: true, message: 'Every question id must be a UUID.' })
  @ArrayUnique({ message: 'Question ids must be unique.' })
  questionIds!: string[]
}
