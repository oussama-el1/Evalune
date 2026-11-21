export type ImportFormat = "csv" | "docx"

export interface ImportSelection {
    format: ImportFormat,
    file: File
}

export interface ImportFileError {
  fileName: string
  message: string
}