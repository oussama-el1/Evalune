import type { ImportRow } from './import-row'

/** Rows wait in this tab until the teacher saves them, so leaving the step loses nothing. */
export type StoredImport = {
  fileName: string
  rows: ImportRow[]
  /** Reused when a save's answer was lost, so the retry cannot save twice. */
  saveId: string
}

const PREFIX = 'evalune-import:'
const key = (examId: string) => `${PREFIX}v2:${examId}`

export function loadImport(examId: string): StoredImport | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key(examId)) ?? 'null')
    return isStoredImport(stored) && stored.rows.length > 0 ? stored : null
  } catch {
    return null
  }
}

/** Returns false when the browser refused to store the rows (private mode, full storage). */
export function storeImport(examId: string, value: StoredImport): boolean {
  try {
    sessionStorage.setItem(key(examId), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function clearImport(examId: string): void {
  try {
    sessionStorage.removeItem(key(examId))
  } catch {
    // Nothing stored, nothing to clear.
  }
}

/** On sign-out: one account's rows must not stay in the tab for the next one. */
export function clearAllImports(): void {
  try {
    for (const name of Object.keys(sessionStorage)) {
      if (name.startsWith(PREFIX)) sessionStorage.removeItem(name)
    }
  } catch {
    // Storage unavailable, nothing to clear.
  }
}

function isStoredImport(value: unknown): value is StoredImport {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<StoredImport>
  return typeof candidate.fileName === 'string' && typeof candidate.saveId === 'string' && Array.isArray(candidate.rows)
    && candidate.rows.every((row) => typeof row?.id === 'string' && typeof row.draft === 'object' && row.draft !== null
      && Array.isArray(row.problems) && Array.isArray(row.notes))
}
