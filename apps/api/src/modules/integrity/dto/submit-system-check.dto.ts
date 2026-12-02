import { IsIn, IsBoolean, IsArray, ArrayNotEmpty, ValidateNested, IsObject } from 'class-validator'
import type { SystemCheckType } from '@evalune/contracts'
import { Type } from 'class-transformer'




export class SystemCheckItemDto
{
  @IsIn(['browser', 'fullscreen', 'screens'])
  check!: SystemCheckType

  @IsBoolean()
  passed!: boolean
}


export class SubmitSystemCheckDto
{
  
    @IsArray()
    @ArrayNotEmpty()
    @ValidateNested({ each: true })
    @IsObject({ each: true })
    @Type(() => SystemCheckItemDto)
    results!: SystemCheckItemDto[]
}