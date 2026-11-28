export type ImportFormat = "csv" | "docx"

export interface ImportSelection {
    format: ImportFormat,
    file: File
}

export interface ImportFileError {
  fileName: string
  message: string
}

export type ImportQuestionType = "qcm_single" | "qcm_multiple" | "short"

export type ImportDifficulty = "easy" | "medium" | "hard"

export interface ImportedQuestion {
    type: string
    text: string
    options: string[]
    correctOptions: string[]
    referenceAnswer: string
    gradingNotes: string | null
    points: number | null
    difficulty: string
    partialCredit: boolean | null
    tags: string
    imageFileId: string | null
}

export interface ParsedImportRow {
    status: "OK" | "Error"
    data: ImportedQuestion
    issues: string[]
}
