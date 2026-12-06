import { ArrayUnique, IsArray, IsInt, IsNotEmpty, IsString, Max, Min, ValidateBy, ValidateIf } from 'class-validator'

const MAX_SHORT_ANSWER_CODE_POINTS = 10_000
export const SHORT_ANSWER_TEXT_ERROR =
  'Use nonblank text of at most 10,000 Unicode code points without NUL, or null to clear the answer.'

export function isValidShortAnswerText(value: unknown): value is string | null {
  return value === null || (typeof value === 'string'
    && value.length <= MAX_SHORT_ANSWER_CODE_POINTS * 2
    && /\S/u.test(value) && !value.includes('\0')
    && [...value].length <= MAX_SHORT_ANSWER_CODE_POINTS)
}

/** The service checks which answer field belongs to the frozen Question type. */
export class SaveAttemptAnswerDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  version!: number

  @ValidateIf((body: SaveAttemptAnswerDto, value: unknown) => value !== undefined || body.text === undefined)
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  selectedOptionIds?: string[]

  @ValidateIf((_, value: unknown) => value !== undefined)
  @ValidateBy({
    name: 'shortAnswerText',
    validator: { validate: isValidShortAnswerText, defaultMessage: () => SHORT_ANSWER_TEXT_ERROR },
  })
  @ValidateBy({
    name: 'exclusiveAnswerText',
    validator: {
      validate: (_, args) => (args?.object as SaveAttemptAnswerDto).selectedOptionIds === undefined,
      defaultMessage: () => 'Supply either text or selectedOptionIds.',
    },
  })
  text?: string | null
}

// The service checks the selected variant against the frozen type after authorization.
