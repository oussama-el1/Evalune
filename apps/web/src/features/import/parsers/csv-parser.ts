import type {ImportedQuestion, ParsedImportRow} from '../types/import-types'
import { validateImportedQuestion } from '../validation/import-validator'
import { readFileAsText, type FileReadProgress } from './file-reader'

const EXPECTED_HEADERS = [
    'type',
    'question',
    'options',
    'correct_options',
    'reference_answer',
    'grading_notes',
    'points',
    'difficulty',
    'partial_credit',
    'tags',
]

function validateHeaders(headers: string[]): boolean {
    if (headers.length !== EXPECTED_HEADERS.length) {
        return false
    }

    return headers.every((header, index) => {
        return header === EXPECTED_HEADERS[index]
    })
}

function splitValues(value: string): string[] {
    if (value.trim() === '') {
        return []
    }

    return value
        .split('|')
        .map((item) => item.trim())
        .filter(Boolean)
}

function parsePoints(value: string): number | null {
    if (value.trim() === '') {
        return null
    }

    const points = Number(value)

    return Number.isFinite(points) ? points : null
}

function parsePartialCredit(value: string): boolean | null {
    const normalizedValue = value.trim().toLowerCase()

    if (normalizedValue === 'true') {
        return true
    }

    if (normalizedValue === 'false') {
        return false
    }

    return null
}

function createImportedQuestion(row: string[]): ImportedQuestion {
    const gradingNotes = (row[5] ?? '').trim()

    return {
        type: (row[0] ?? '').trim(),
        text: (row[1] ?? '').trim(),
        options: splitValues(row[2] ?? ''),
        correctOptions: splitValues(row[3] ?? '').map((option) => {
            return option.toUpperCase()
        }),
        referenceAnswer: (row[4] ?? '').trim(),
        gradingNotes: gradingNotes || null,
        points: parsePoints(row[6] ?? ''),
        difficulty: (row[7] ?? '').trim().toLowerCase(),
        partialCredit: parsePartialCredit(row[8] ?? ''),
        tags: (row[9] ?? '').trim(),
        imageFileId: null,
    }
}

export async function readCsvFile(file: File, onProgress: FileReadProgress): Promise<string> {
    try {
        return await readFileAsText(file, onProgress)
    } catch {
        throw new Error('Unable to read the CSV file.')
    }
}

export function parseCsvRows(content: string): ParsedImportRow[] {
    const lines = content
        .split("\n")
        .filter((line) => line.trim() !== '')

    if (lines.length === 0) {
        throw new Error('The CSV file is empty.')
    }

    const table = lines.map((line) => {
        return line.split(',')
    })
    const headers = table[0].map((header) => header.trim())

    if (!validateHeaders(headers)) {
        throw new Error('The CSV headers are invalid.')
    }

    const rows = table.slice(1)

    if (rows.length === 0) {
        throw new Error('The CSV file contains no questions.')
    }

    return rows.map((row) => {
        const data = createImportedQuestion(row)
        const issues: string[] = []

        if (row.length !== EXPECTED_HEADERS.length) {
            issues.push(`Expected ${EXPECTED_HEADERS.length} fields, found ${row.length}.`)
        }

        for (const issue of validateImportedQuestion(data)) {
            issues.push(issue)
        }

        return {
            status: issues.length === 0 ? 'OK' : 'Error',
            data,
            issues: issues,
        }
    })
}

export async function parseCsvFile(file: File, onProgress: FileReadProgress): Promise<ParsedImportRow[]> {
    const content = await readCsvFile(file, (progress) => {
        onProgress(progress * 0.9)
    })
    const rows = parseCsvRows(content)

    onProgress(1)
    return rows
}
