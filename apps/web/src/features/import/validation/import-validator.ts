import type { ImportedQuestion } from '../types/import-types'

const ALLOWED_TYPES = [
    'qcm_single',
    'qcm_multiple',
    'short',
]

const ALLOWED_DIFFICULTIES = [
    'easy',
    'medium',
    'hard',
]

function validateQcmQuestion(data: ImportedQuestion, issues: string[]): void {
    if (data.options.length < 2) {
        issues.push('A QCM question must have at least two options.')
    }

    data.options.forEach((option, index) => {
        if (option.trim() === '') {
            const optionLetter = String.fromCharCode(65 + index)
            issues.push(`Option ${optionLetter} is required.`)
        }
    })

    const normalizedOptions = data.options
        .map((option) => option.trim().toLowerCase())
        .filter((option) => option !== '')

    if (new Set(normalizedOptions).size !== normalizedOptions.length) {
        issues.push('Question options must be unique.')
    }

    const validOptionIds = data.options.map((_, index) => {
        return String.fromCharCode(65 + index)
    })
    const invalidIds = data.correctOptions.filter((id) => {
        return !validOptionIds.includes(id)
    })

    if (invalidIds.length > 0) {
        issues.push(`Unknown correct option: ${invalidIds.join('|')}.`)
    }

    if (new Set(data.correctOptions).size !== data.correctOptions.length) {
        issues.push('Correct options cannot be repeated.')
    }

    const correctOptionCount = data.correctOptions.length

    if (data.type === 'qcm_single') {
        if (correctOptionCount === 0) {
            issues.push('A single-choice question requires a correct option.')
        } else if (correctOptionCount > 1) {
            issues.push('A single-choice question can only have one correct option.')
        }
    }

    if (data.type === 'qcm_multiple' && correctOptionCount < 2) {
        issues.push('A multiple-choice question must have at least two correct options.')
    }

    if (data.referenceAnswer.trim() !== '') {
        issues.push('A QCM question cannot have a reference answer.')
    }

    if (data.gradingNotes !== null) {
        issues.push('A QCM question cannot have grading notes.')
    }

    if (data.type === 'qcm_single' && data.partialCredit === true) {
        issues.push('A single-choice question cannot use partial credit.')
    }
}

function validateShortQuestion(data: ImportedQuestion, issues: string[]): void {
    if (data.options.length > 0) {
        issues.push('A short question cannot have options.')
    }

    if (data.correctOptions.length > 0) {
        issues.push('A short question cannot have correct options.')
    }

    if (data.referenceAnswer.trim() === '') {
        issues.push('A short question requires a reference answer.')
    }

    if (data.partialCredit === true) {
        issues.push('A short question cannot use partial credit.')
    }
}

function validateQuestionLogic(data: ImportedQuestion, issues: string[]): void {
    if (data.type === 'qcm_single' || data.type === 'qcm_multiple') {
        validateQcmQuestion(data, issues)
    } else if (data.type === 'short') {
        validateShortQuestion(data, issues)
    }
}

export function validateImportedQuestion(data: ImportedQuestion): string[] {
    const issues: string[] = []

    if (data.type === '') {
        issues.push('Question type is required.')
    } else if (!ALLOWED_TYPES.includes(data.type)) {
        issues.push(`Invalid question type "${data.type}".`)
    }

    if (data.text.trim() === '') {
        issues.push('Question text is required.')
    }

    if (data.points === null || !Number.isFinite(data.points)) {
        issues.push('Points must be a valid number.')
    } else if (data.points <= 0) {
        issues.push('Points must be greater than zero.')
    }

    if (data.difficulty === '') {
        issues.push('Difficulty is required.')
    } else if (!ALLOWED_DIFFICULTIES.includes(data.difficulty)) {
        issues.push(`Invalid difficulty "${data.difficulty}".`)
    }

    if (data.partialCredit === null) {
        issues.push('Partial credit must be true or false.')
    }

    if (data.tags.trim() === '') {
        issues.push('Tag is required.')
    }

    validateQuestionLogic(data, issues)

    return issues
}
