let fallbackSequence = 0

export function createImportRowId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID()
    }

    fallbackSequence += 1
    return `import-row-${Date.now()}-${fallbackSequence}`
}
