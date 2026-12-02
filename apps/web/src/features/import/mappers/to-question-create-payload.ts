import {
    Difficulty,
    QuestionType,
    type CreateQuestionRequest,
    type QuestionOption,
} from '@evalune/contracts'
import type {
    ImportedQuestion,
    ParsedImportRow,
} from '../types/import-types'
import { createImportRowId } from '../utils/create-import-row-id'
import { validateImportedQuestion } from '../validation/import-validator'

function isQuestionType(value: string): value is QuestionType {
    return Object.values(QuestionType).includes(value as QuestionType)
}

function isDifficulty(value: string): value is Difficulty {
    return Object.values(Difficulty).includes(value as Difficulty)
}

function requireValidQuestion(question: ImportedQuestion): asserts question is ImportedQuestion & {
    type: QuestionType
    difficulty: Difficulty
    points: number
    partialCredit: boolean
} {
    if (
        !isQuestionType(question.type) ||
        !isDifficulty(question.difficulty) ||
        question.points === null ||
        question.partialCredit === null
    ) {
        throw new Error('Only valid imported questions can be prepared for saving.')
    }
}

export function toQuestionCreatePayload(
    row: ParsedImportRow,
): CreateQuestionRequest {
    const question = row.data
    const issues = validateImportedQuestion(question)

    if (row.status !== 'OK' || issues.length > 0) {
        throw new Error('Fix every question error before saving.')
    }

    requireValidQuestion(question)

    const options: QuestionOption[] = question.options.map(
        (text) => ({
            id: createImportRowId(),
            text,
        }),
    )
    const correctOptionIds = question.correctOptions.map((letter) => {
        const index = letter.charCodeAt(0) - 65
        const option = options[index]

        if (!option) {
            throw new Error(`Unknown correct option ${letter}.`)
        }

        return option.id
    })

    const metadata = {
        text: question.text,
        points: question.points,
        difficulty: question.difficulty,
        tags: [question.tags],
    }

    if (question.type === 'short') {
        return {
            ...metadata,
            type: 'short',
            referenceAnswer: question.referenceAnswer,
            gradingNotes: question.gradingNotes,
        }
    }

    if (question.type === 'qcm_multiple') {
        const [firstCorrectOptionId, ...remainingCorrectOptionIds] =
            correctOptionIds

        if (!firstCorrectOptionId) {
            throw new Error('A multiple-choice question requires a correct option.')
        }

        return {
            ...metadata,
            type: 'qcm_multiple',
            options,
            correctOptionIds: [
                firstCorrectOptionId,
                ...remainingCorrectOptionIds,
            ],
            partialCredit: question.partialCredit,
        }
    }

    const [correctOptionId] = correctOptionIds

    if (!correctOptionId) {
        throw new Error('A single-choice question requires a correct option.')
    }

    return {
        ...metadata,
        type: 'qcm_single',
        options,
        correctOptionIds: [correctOptionId],
        partialCredit: false,
    }
}
