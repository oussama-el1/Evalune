import type { ImportFormat } from '../types/import-types'

const CSV_MIME_TYPES = new Set([
    '',
    'text/csv',
    'text/plain',
    'application/csv',
    'application/vnd.ms-excel',
])

const DOCX_MIME_TYPES = new Set([
    '',
    'application/octet-stream',
    'application/zip',
    'application/x-zip-compressed',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

export function validateImportFile(file: File, format: ImportFormat): string | null {
    if (format === 'docx') {
        if (!DOCX_MIME_TYPES.has(file.type)) {
            return 'The selected file does not have a DOCX MIME type.'
        }
        return null
    }

    if (!CSV_MIME_TYPES.has(file.type)) {
        return 'The selected file does not have a CSV MIME type.'
    }

    return null
}
