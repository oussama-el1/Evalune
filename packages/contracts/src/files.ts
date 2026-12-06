// Files (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const FilePurpose = {
  avatar: 'avatar',
  question_image: 'question_image',
  import_file: 'import_file',
  export: 'export',
} as const
export type FilePurpose = (typeof FilePurpose)[keyof typeof FilePurpose]

export type UploadPurpose = Exclude<FilePurpose, 'export'>

export const MAX_UPLOAD_BYTES = 10_485_760 // 10 MB

export const UploadRules = {
  avatar: { extensions: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 2_097_152 /* 2 MB */ },
  question_image: { extensions: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 5_242_880 /* 5 MB */ },
  import_file: { extensions: ['docx', 'csv'], maxBytes: 10_485_760 /* 10 MB */ },
} as const satisfies Record<UploadPurpose, { extensions: readonly string[]; maxBytes: number }>

export const AVATAR_MIN_PIXELS = 256

export interface UploadFileRequest {
  purpose: UploadPurpose
}

export interface FileInfo {
  id: string
  purpose: FilePurpose
  originalName: string
  mimeType: string
  sizeBytes: number
  createdAt: string
  url: string
}
