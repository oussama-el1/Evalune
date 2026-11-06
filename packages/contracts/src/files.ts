// Files (Member 1). Enum values match apps/api/prisma/schema.prisma exactly (docs/database.md#enumerations).

export const FilePurpose = {
  avatar: 'avatar',
  question_image: 'question_image',
  import_file: 'import_file',
  export: 'export',
} as const
export type FilePurpose = (typeof FilePurpose)[keyof typeof FilePurpose]
