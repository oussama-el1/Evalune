import type { ParsedImportRow } from '../types/import-types'

const IMPORT_STORAGE_KEY = 'evalune-import-rows'

export function loadImportRows(): ParsedImportRow[] {
    const storedRows = sessionStorage.getItem(IMPORT_STORAGE_KEY)

    if (!storedRows) {
        return []
    }

    try {
        const parsedRows: unknown = JSON.parse(storedRows)

        if (!Array.isArray(parsedRows)) {
            return []
        }

        return parsedRows as ParsedImportRow[]
    } catch {
        clearImportRows()
        return []
    }
}

export function saveImportRows(rows: ParsedImportRow[]): void {
    sessionStorage.setItem(IMPORT_STORAGE_KEY, JSON.stringify(rows))
}

export function clearImportRows(): void {
    sessionStorage.removeItem(IMPORT_STORAGE_KEY)
}
