import {
  IsUUID,
  IsEnum,
  IsDateString,
  IsInt,
  IsOptional,
  IsObject,
  Min,
  IsArray,
  ArrayNotEmpty,
  ArrayMaxSize,
  ValidateNested,
  Max,
} from 'class-validator'

import { Type } from 'class-transformer'

import {
  IntegrityEventInput,
  IntegrityEventRequest,
  IntegrityEventType,

} from '@evalune/contracts'

export class IntegrityEventDto implements IntegrityEventInput
{
  @IsUUID()
  clientEventId!: string

  @IsEnum(IntegrityEventType)
  type!: IntegrityEventType

  @IsDateString()
  occurredAt!: string

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  durationMs?: number

  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>
}

export class SubmitIntegrityEventsDto implements IntegrityEventRequest
{
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => IntegrityEventDto)
  events!: IntegrityEventDto[]
}