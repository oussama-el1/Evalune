// Analytics and exports (Member 3). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const ExportFormat = {
  pdf: 'pdf',
  csv: 'csv',
  json: 'json',
  xml: 'xml',
} as const
export type ExportFormat = (typeof ExportFormat)[keyof typeof ExportFormat]

export const ExportStatus = {
  queued: 'queued',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
} as const
export type ExportStatus = (typeof ExportStatus)[keyof typeof ExportStatus]
