import type { FileInfo } from '@evalune/contracts'
import type { Prisma } from '../../generated/prisma/client'

export const fileInfoSelect = {
  id: true,
  purpose: true,
  originalName: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} as const satisfies Prisma.FileSelect

type FileInfoRow = Prisma.FileGetPayload<{ select: typeof fileInfoSelect }>

export function toFileInfo(row: FileInfoRow, url: string): FileInfo {
  return { ...row, createdAt: row.createdAt.toISOString(), url }
}
