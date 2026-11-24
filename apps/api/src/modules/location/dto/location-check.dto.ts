
import {
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator'
import {
  LocationCheckRequest,
  LocationRecheckRequest,
} from '@evalune/contracts'


export class LocationCheckRequestDto {

  @IsOptional()
  @IsNumber({}, { message: 'lat must be a valid number' })
  @Min(-90, { message: 'lat must be between -90 and 90' })
  @Max(90, { message: 'lat must be between -90 and 90' })
  lat?: number | null

  @IsOptional()
  @IsNumber({}, { message: 'lng must be a valid number' })
  @Min(-180, { message: 'lng must be between -180 and 180' })
  @Max(180, { message: 'lng must be between -180 and 180' })
  lng?: number | null

  @IsOptional()
  @IsNumber({}, { message: 'accuracyM must be a valid number' })
  @Min(0, { message: 'accuracyM cannot be negative' })
  accuracyM?: number | null

  @IsOptional()
  @IsString({ message: 'roomCode must be a string' })
  roomCode?: string | null
}


export class LocationRecheckRequestDto {
  @IsOptional()
  @IsNumber({}, { message: 'lat must be a valid number' })
  @Min(-90, { message: 'lat must be between -90 and 90' })
  @Max(90, { message: 'lat must be between -90 and 90' })
  lat?: number | null
  @IsOptional()
  @IsNumber({}, { message: 'lng must be a valid number' })
  @Min(-180, { message: 'lng must be between -180 and 180' })
  @Max(180, { message: 'lng must be between -180 and 180' })
  lng?: number | null
  @IsOptional()
  @IsNumber({}, { message: 'accuracyM must be a valid number' })
  @Min(0, { message: 'accuracyM cannot be negative' })
  accuracyM?: number | null
}
