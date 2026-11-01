// Questions and exams (Member 2). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const QuestionType = {
  qcm_single: 'qcm_single',
  qcm_multiple: 'qcm_multiple',
  short: 'short',
} as const
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType]

export const Difficulty = {
  easy: 'easy',
  medium: 'medium',
  hard: 'hard',
} as const
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty]

export const ExamType = {
  remote: 'remote',
  on_site: 'on_site',
} as const
export type ExamType = (typeof ExamType)[keyof typeof ExamType]

export const ExamStatus = {
  draft: 'draft',
  published: 'published',
  open: 'open',
  closed: 'closed',
  in_review: 'in_review',
  results_published: 'results_published',
  cancelled: 'cancelled',
} as const
export type ExamStatus = (typeof ExamStatus)[keyof typeof ExamStatus]

export const ResultsVisibility = {
  score_only: 'score_only',
  score_and_corrections: 'score_and_corrections',
} as const
export type ResultsVisibility = (typeof ResultsVisibility)[keyof typeof ResultsVisibility]
