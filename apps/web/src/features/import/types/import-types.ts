export type ImportFormat = 'csv' | 'docx'

export interface ImportSelection {
    format: ImportFormat
    file: File
}

export interface ImportFileError {
    fileName: string
    message: string
}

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
}

export interface ParsedImportRow {
    id: string
    status: 'OK' | 'Error'
    data: ImportedQuestion
    issues: string[]
}
