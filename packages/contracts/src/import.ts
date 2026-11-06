// Import (Member 3). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const ImportFormat = {
  csv: 'csv',
  docx: 'docx',
} as const
export type ImportFormat = (typeof ImportFormat)[keyof typeof ImportFormat]

export const ImportStatus = {
  queued: 'queued',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
  committed: 'committed',
} as const
export type ImportStatus = (typeof ImportStatus)[keyof typeof ImportStatus]

export const ImportParser = {
  rules: 'rules',
  ai: 'ai',
} as const
export type ImportParser = (typeof ImportParser)[keyof typeof ImportParser]

export const ImportRowStatus = {
  ok: 'ok',
  check: 'check',
  error: 'error',
} as const
export type ImportRowStatus = (typeof ImportRowStatus)[keyof typeof ImportRowStatus]
