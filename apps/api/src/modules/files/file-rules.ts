import type {
  PlatformRole,
  UploadPurpose,
  MAX_UPLOAD_BYTES as ContractMaxUploadBytes,
  UploadRules as ContractUploadRules,
} from '@evalune/contracts'

export const MAX_UPLOAD_BYTES = 10_485_760 satisfies typeof ContractMaxUploadBytes // 10 MB

export const UploadRules = {
  avatar: { extensions: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 2_097_152 /* 2 MB */ },
  question_image: { extensions: ['png', 'jpg', 'jpeg', 'webp'], maxBytes: 5_242_880 /* 5 MB */ },
  import_file: { extensions: ['docx', 'csv'], maxBytes: 10_485_760 /* 10 MB */ },
} as const satisfies typeof ContractUploadRules

export const UPLOAD_PURPOSES = Object.keys(UploadRules) as UploadPurpose[]

export const UPLOAD_ROLES: Record<UploadPurpose, readonly PlatformRole[]> = {
  avatar: ['admin', 'teacher', 'student'],
  question_image: ['teacher'],
  import_file: ['teacher'],
}

export const EXPECTED_CONTENT = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  csv: null,
} as const satisfies Record<(typeof UploadRules)[UploadPurpose]['extensions'][number], string | null>

export type AllowedExtension = keyof typeof EXPECTED_CONTENT

export function canUpload(role: PlatformRole, purpose: UploadPurpose): boolean {
  return UPLOAD_ROLES[purpose].includes(role)
}

export function extensionOf(fileName: string): string | null {
  if (fileName.includes(':') || /[\u0000-\u001f\u007f]/.test(fileName)) return null
  const dot = fileName.lastIndexOf('.')
  if (dot <= 0 || dot === fileName.length - 1) return null
  return fileName.slice(dot + 1).toLowerCase()
}

export function isAllowedExtension(purpose: UploadPurpose, extension: string): extension is AllowedExtension {
  return (UploadRules[purpose].extensions as readonly string[]).includes(extension)
}

/** Files the app writes itself (US-40 exports, G6). Never uploaded, so no upload rules. */
export type GeneratedPurpose = 'export'
export const GENERATED_EXTENSIONS = ['csv', 'pdf'] as const
export type GeneratedExtension = (typeof GENERATED_EXTENSIONS)[number]

export function isGeneratedExtension(extension: string | null): extension is GeneratedExtension {
  return extension !== null && (GENERATED_EXTENSIONS as readonly string[]).includes(extension)
}

/** Files holding other people's data: the signed link also needs the owner's session. */
const OWNER_ONLY_PURPOSES: readonly string[] = ['export'] satisfies GeneratedPurpose[]

export function needsOwnerSession(purpose: string): boolean {
  return OWNER_ONLY_PURPOSES.includes(purpose)
}
