import { Transform } from 'class-transformer'
import { Equals, IsInt, IsString, Length, Max, Min } from 'class-validator'
import { MAX_TEACHER_EXTENSION_SECONDS, MAX_TEACHER_MESSAGE_LENGTH, MAX_TEACHER_REASON_LENGTH } from '@evalune/contracts'

export class TeacherMessageDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, MAX_TEACHER_MESSAGE_LENGTH)
  message!: string
}

export class TeacherAddTimeDto {
  @IsInt()
  @Min(1)
  @Max(MAX_TEACHER_EXTENSION_SECONDS)
  seconds!: number
}

export class TeacherReasonDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, MAX_TEACHER_REASON_LENGTH)
  reason!: string
}

export class TeacherForceSubmitDto {
  @Equals(true)
  confirm!: true
}
