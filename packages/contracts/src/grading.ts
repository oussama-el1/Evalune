// Grading and results (Member 3). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const AiSuggestionStatus = {
  pending: 'pending',
  ready: 'ready',
  failed: 'failed',
} as const
export type AiSuggestionStatus = (typeof AiSuggestionStatus)[keyof typeof AiSuggestionStatus]

export const SimilarityStatus = {
  open: 'open',
  dismissed: 'dismissed',
  escalated: 'escalated',
} as const
export type SimilarityStatus = (typeof SimilarityStatus)[keyof typeof SimilarityStatus]
