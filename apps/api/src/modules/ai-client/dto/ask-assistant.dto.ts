// Owner: Member 3
import { Transform } from 'class-transformer'
import { IsNotEmpty, IsString, MaxLength } from 'class-validator'
import { ASSISTANT_QUESTION_MAX_LENGTH, type AskAssistantRequest } from '@evalune/contracts'

/** POST /assistant/ask. The question is trimmed; a blank one is refused before any AI call. */
export class AskAssistantDto implements AskAssistantRequest {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Type a question.' })
  @MaxLength(ASSISTANT_QUESTION_MAX_LENGTH, { message: `Keep the question under ${ASSISTANT_QUESTION_MAX_LENGTH} characters.` })
  question!: string
}
