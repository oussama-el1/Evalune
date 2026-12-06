// Owner: Member 3
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsString, IsUUID, Length, MaxLength } from 'class-validator'
import { Transform } from 'class-transformer'
import type { CorrectAnswerKeyRequest } from '@evalune/contracts'

/** PATCH /questions/{questionId}/answer-key. The ids are checked against the frozen options in the service. */
export class CorrectAnswerKeyDto implements CorrectAnswerKeyRequest {
  @IsUUID()
  examId!: string

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(26)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  correctOptionIds!: string[]

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 1000)
  reason!: string
}
