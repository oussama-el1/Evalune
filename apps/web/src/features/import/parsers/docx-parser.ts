import mammoth from 'mammoth'
import type {
    ImportedQuestion,
    ParsedImportRow,
} from '../types/import-types'
import { validateImportedQuestion } from '../validation/import-validator'
import { createImportRowId } from '../utils/create-import-row-id'
import {
    readFileAsArrayBuffer,
    type FileReadProgress,
} from './file-reader'

function createQuestion(text: string, points: number | null): ImportedQuestion {
    return {
        type: '',
        text,
        options: [],
        correctOptions: [],
        referenceAnswer: '',
        gradingNotes: null,
        points,
        difficulty: '',
        partialCredit: null,
        tags: '',
    }
}

function finishQuestion(question: ImportedQuestion, parsingIssues: string[]): ParsedImportRow {

    const issues = [
        ...parsingIssues,
        ...validateImportedQuestion(question),
    ]

    return {
        id: createImportRowId(),
        status: issues.length === 0 ? 'OK' : 'Error',
        data: question,
        issues,
    }
}

function parseBoolean(value: string): boolean | null {
    const normalizedValue = value.trim().toLowerCase()

    if (normalizedValue === 'true') {
        return true
    }

    if (normalizedValue === 'false') {
        return false
    }

    return null
}

export function parseDocxParagraphs(paragraphs: string[]): ParsedImportRow[] {
    const rows: ParsedImportRow[] = []
    let currentQuestion: ImportedQuestion | null = null
    let currentIssues: string[] = []
    let expectedQuestionNumber = 1

    for (const paragraph of paragraphs) {

        const questionMatch = paragraph.match(
            /^(\d+)\.\s+(.+?)\s+\[(\d+(?:\.\d{1,2})?)\s+points?\]$/i,
        )

        if (questionMatch) {
            if (currentQuestion) {
                rows.push(finishQuestion(currentQuestion, currentIssues))
            }

            const questionNumber = Number(questionMatch[1])
            const questionText = questionMatch[2]?.trim() ?? ''
            const points = Number(questionMatch[3])

            currentQuestion = createQuestion(
                questionText,
                Number.isFinite(points) ? points : null,
            )
            currentIssues = []

            if (questionNumber !== expectedQuestionNumber) {
                currentIssues.push(
                    `Expected question ${expectedQuestionNumber}, found question ${questionNumber}.`,
                )
            }

            expectedQuestionNumber = questionNumber + 1
            continue
        }

        if (!currentQuestion) {
            continue
        }

        const typeMatch = paragraph.match(/^Type:\s*(.+)$/i)
        if (typeMatch) {
            currentQuestion.type = typeMatch[1]?.trim().toLowerCase() ?? ''
            continue
        }

        const optionMatch = paragraph.match(/^([A-F])\)\s*(.+)$/i)
        if (optionMatch) {
            const optionLetter = optionMatch[1]?.toUpperCase() ?? ''
            const expectedLetter = String.fromCharCode(
                65 + currentQuestion.options.length,
            )

            if (optionLetter !== expectedLetter) {
                currentIssues.push(
                    `Expected option ${expectedLetter}, found option ${optionLetter}.`,
                )
            }

            currentQuestion.options.push(optionMatch[2]?.trim() ?? '')
            continue
        }

        const answerMatch = paragraph.match(/^Answer:\s*(.*)$/i)
        if (answerMatch) {
            currentQuestion.correctOptions = (answerMatch[1] ?? '')
                .split('|')
                .map((answer) => answer.trim().toUpperCase())
                .filter(Boolean)
            continue
        }

        const referenceMatch = paragraph.match(/^Reference:\s*(.*)$/i)
        if (referenceMatch) {
            currentQuestion.referenceAnswer = referenceMatch[1]?.trim() ?? ''
            continue
        }

        const gradingNotesMatch = paragraph.match(/^Grading notes:\s*(.*)$/i)
        if (gradingNotesMatch) {
            currentQuestion.gradingNotes =
                gradingNotesMatch[1]?.trim() || null
            continue
        }

        const difficultyMatch = paragraph.match(/^Difficulty:\s*(.*)$/i)
        if (difficultyMatch) {
            currentQuestion.difficulty =
                difficultyMatch[1]?.trim().toLowerCase() ?? ''
            continue
        }

        const partialCreditMatch = paragraph.match(/^Partial credit:\s*(.*)$/i)
        if (partialCreditMatch) {
            currentQuestion.partialCredit = parseBoolean(
                partialCreditMatch[1] ?? '',
            )
            continue
        }

        const tagMatch = paragraph.match(/^Tag:\s*(.*)$/i)
        if (tagMatch) {
            currentQuestion.tags = tagMatch[1]?.trim() ?? ''
            continue
        }

        throw new Error(
            `The DOCX contains an unsupported line: "${paragraph}".`,
        )
    }

    if (currentQuestion) {
        rows.push(finishQuestion(currentQuestion, currentIssues))
    }

    if (rows.length === 0) {
        throw new Error('The DOCX file contains no questions.')
    }

    return rows
}

async function readDocxParagraphs(
    file: File,
    onProgress: FileReadProgress,
): Promise<string[]> {
    try {
        const arrayBuffer = await readFileAsArrayBuffer(file, (progress) => {
            onProgress(progress * 0.8)
        })
        const result = await mammoth.extractRawText({ arrayBuffer })

        onProgress(0.9)

        return result.value
            .split(/\r?\n\s*\r?\n/)
            .map((paragraph) => paragraph.trim())
            .filter(Boolean)
    } catch {
        throw new Error('Unable to read the DOCX file.')
    }
}

export async function parseDocxFile(
    file: File,
    onProgress: FileReadProgress,
): Promise<ParsedImportRow[]> {
    const paragraphs = await readDocxParagraphs(file, onProgress)
    const rows = parseDocxParagraphs(paragraphs)

    onProgress(1)
    return rows
}
