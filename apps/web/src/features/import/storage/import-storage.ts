import type { ParsedImportRow } from '../types/import-types'
import { createImportRowId } from '../utils/create-import-row-id'

const IMPORT_STORAGE_PREFIX = 'evalune-import-rows'

export type ImportStorageResult =
    | { ok: true }
    | { ok: false; message: string }

function storageKey(examId: string): string {
    return `${IMPORT_STORAGE_PREFIX}:${examId}`
}

export function loadImportRows(examId: string): ParsedImportRow[] {
    try {
        const storedRows = sessionStorage.getItem(storageKey(examId))

        if (!storedRows) {
            return []
        }

        const parsedRows: unknown = JSON.parse(storedRows)

        if (!Array.isArray(parsedRows)) {
            clearImportRows(examId)
            return []
        }

        return parsedRows.map((storedRow) => {
            const row = storedRow as ParsedImportRow

            return {
                ...row,
                id: typeof row.id === 'string' && row.id !== ''
                    ? row.id
                    : createImportRowId(),
            }
        })
    } catch {
        clearImportRows(examId)
        return []
    }
}

export function saveImportRows(rows: ParsedImportRow[], examId: string): ImportStorageResult {
    try {
        sessionStorage.setItem(storageKey(examId), JSON.stringify(rows))
        return { ok: true }
    } catch {
        return {
            ok: false,
            message: 'The imported questions could not be stored.',
        }
    }
}

export function clearImportRows(examId: string): ImportStorageResult {
    try {
        sessionStorage.removeItem(storageKey(examId))
        return { ok: true }
    } catch {
        return {
            ok: false,
            message: 'The saved import could not be removed.',
        }
    }
}
