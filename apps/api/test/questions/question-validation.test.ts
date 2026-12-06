import 'reflect-metadata'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import {
  Difficulty,
  QuestionType,
  type CreateQuestionRequest,
  type QuestionInput,
} from '@evalune/contracts'
import { AppError, type ErrorBody } from '../../src/common/errors/app-error'
import { toFieldErrors } from '../../src/common/validation/validation-exception.factory'
import { CreateQuestionDto, UpdateQuestionDto } from '../../src/modules/questions/dto/question.dto'
import {
  mergeQuestionPatch,
  toCreateQuestionInput,
} from '../../src/modules/questions/question-validation'

const IMAGE_ID = '00000000-0000-4000-8000-000000000000'

const singleRequest = {
  type: QuestionType.qcm_single,
  text: 'What is the capital of Morocco?',
  options: [
    { id: 'a', text: 'Casablanca' },
    { id: 'b', text: 'Rabat' },
  ],
  correctOptionIds: ['b'],
} satisfies CreateQuestionRequest

describe('question DTO and whole-state validation', () => {
  it('normalizes a valid single-choice request to the canonical Prisma shape', async () => {
    const dto = await validCreateDto(singleRequest)
    const question = toCreateQuestionInput(dto)

    assert.deepEqual(question, {
      ...singleRequest,
      partialCredit: false,
      referenceAnswer: null,
      gradingNotes: null,
      points: 1,
      tags: [],
      difficulty: Difficulty.medium,
      imageFileId: null,
    })
  })

  it('rejects duplicate option ids and answer keys that do not identify an option', async () => {
    const duplicate = await validCreateDto({
      ...singleRequest,
      options: [
        { id: 'a', text: 'First' },
        { id: 'a', text: 'Second' },
      ],
      correctOptionIds: ['missing'],
    })

    const fieldErrors = captureFieldErrors(() => toCreateQuestionInput(duplicate))
    assert.ok(fieldErrors['options.1.id'])
    assert.ok(fieldErrors.correctOptionIds)
  })

  it('enforces correct-answer cardinality for both QCM types', async () => {
    const single = await validCreateDto({ ...singleRequest, correctOptionIds: ['a', 'b'] })
    assert.match(captureFieldErrors(() => toCreateQuestionInput(single)).correctOptionIds[0], /exactly one/)

    const multiple = await validCreateDto({
      ...singleRequest,
      type: QuestionType.qcm_multiple,
      correctOptionIds: [],
    })
    assert.match(captureFieldErrors(() => toCreateQuestionInput(multiple)).correctOptionIds[0], /at least one/)
  })

  it('reports empty question and option text through the DTO validation pipeline', async () => {
    const dto = plainToInstance(CreateQuestionDto, {
      ...singleRequest,
      text: '   ',
      options: [{ id: 'a', text: '   ' }, singleRequest.options[1]],
    })
    const errors = toFieldErrors(await validate(dto, validationOptions))

    assert.ok(errors.text)
    assert.ok(errors['options.0.text'])
  })

  it('rejects non-positive points and values with more than two decimal places', async () => {
    for (const points of [0, -1, 1.001, 10_000]) {
      const dto = plainToInstance(CreateQuestionDto, { ...singleRequest, points })
      const errors = toFieldErrors(await validate(dto, validationOptions))
      assert.ok(errors.points, `${points} should be rejected`)
    }
  })

  it('rejects blank or duplicate tags and unknown difficulties', async () => {
    const dto = plainToInstance(CreateQuestionDto, {
      ...singleRequest,
      tags: ['biology', 'biology', '   '],
      difficulty: 'expert',
    })
    const errors = toFieldErrors(await validate(dto, validationOptions))

    assert.ok(errors.tags)
    assert.ok(errors.difficulty)
  })

  it('accepts a short answer and stores canonical empty QCM fields', async () => {
    const dto = await validCreateDto({
      type: QuestionType.short,
      text: 'Why is the sky blue?',
      referenceAnswer: 'Blue light is scattered more strongly.',
      gradingNotes: null,
      points: 2.5,
      tags: ['physics'],
      difficulty: Difficulty.hard,
      imageFileId: IMAGE_ID,
    } satisfies CreateQuestionRequest)

    const question = toCreateQuestionInput(dto)
    assert.deepEqual(question.options, [])
    assert.deepEqual(question.correctOptionIds, [])
    assert.equal(question.partialCredit, false)
    assert.equal(question.referenceAnswer, 'Blue light is scattered more strongly.')
  })

  it('rejects a blank short-answer reference', async () => {
    const dto = await validCreateDto({
      type: QuestionType.short,
      text: 'Why is the sky blue?',
      referenceAnswer: '   ',
    })
    assert.ok(captureFieldErrors(() => toCreateQuestionInput(dto)).referenceAnswer)
  })

  it('does not silently discard fields that belong to another creation variant', async () => {
    const shortWithOptions = await validCreateDto({
      type: QuestionType.short,
      text: 'Why is the sky blue?',
      referenceAnswer: 'Because of scattering.',
      options: [],
    })
    assert.ok(captureFieldErrors(() => toCreateQuestionInput(shortWithOptions)).options)

    const qcmWithReference = await validCreateDto({
      ...singleRequest,
      referenceAnswer: null,
    })
    assert.ok(captureFieldErrors(() => toCreateQuestionInput(qcmWithReference)).referenceAnswer)
  })

  it('keeps omitted PATCH fields and applies explicit null to nullable fields', async () => {
    const current = toCreateQuestionInput(await validCreateDto({ ...singleRequest, imageFileId: IMAGE_ID }))
    const patch = await validUpdateDto({ text: 'Updated wording', imageFileId: null })

    const updated = mergeQuestionPatch(current, patch)
    assert.equal(updated.text, 'Updated wording')
    assert.equal(updated.imageFileId, null)
    assert.deepEqual(updated.options, current.options)
    assert.equal(updated.points, current.points)
  })

  it('validates the fully merged state when changing question type', async () => {
    const current = toCreateQuestionInput(await validCreateDto(singleRequest))
    const incompleteTransition = await validUpdateDto({
      type: QuestionType.short,
      referenceAnswer: 'A reference answer',
    })
    const incompleteErrors = captureFieldErrors(() => mergeQuestionPatch(current, incompleteTransition))
    assert.ok(incompleteErrors.options)
    assert.ok(incompleteErrors.correctOptionIds)

    const completeTransition = await validUpdateDto({
      type: QuestionType.short,
      options: [],
      correctOptionIds: [],
      partialCredit: false,
      referenceAnswer: 'A reference answer',
      gradingNotes: null,
    })
    const updated = mergeQuestionPatch(current, completeTransition)
    assert.equal(updated.type, QuestionType.short)
    assert.deepEqual(updated.options, [])
    assert.equal(updated.referenceAnswer, 'A reference answer')
  })
})

const validationOptions = {
  whitelist: true,
  forbidNonWhitelisted: true,
  stopAtFirstError: true,
}

async function validCreateDto(payload: object): Promise<CreateQuestionDto> {
  const dto = plainToInstance(CreateQuestionDto, payload)
  assert.deepEqual(toFieldErrors(await validate(dto, validationOptions)), {})
  return dto
}

async function validUpdateDto(payload: object): Promise<UpdateQuestionDto> {
  const dto = plainToInstance(UpdateQuestionDto, payload)
  assert.deepEqual(toFieldErrors(await validate(dto, validationOptions)), {})
  return dto
}

function captureFieldErrors(action: () => QuestionInput): Record<string, string[]> {
  try {
    action()
  } catch (error) {
    assert.ok(error instanceof AppError)
    const body = error.getResponse() as ErrorBody
    assert.equal(error.getStatus(), 422)
    return body.fieldErrors ?? {}
  }
  assert.fail('Expected question validation to fail.')
}
