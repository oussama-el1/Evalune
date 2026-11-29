import type { UpdateLocationRule } from '@evalune/contracts'
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Max,
  Min,
  ValidateBy,
  ValidateIf,
  ValidationOptions,
} from 'class-validator'

import { isIP } from 'node:net'




export function isValidCidr(value: string): boolean
{
  if (typeof value !== 'string' || value.includes('%')) return false
  const parts = value.split('/')

  if (parts.length !== 2) return false

  const [ip, prefixStr] = parts

  if (!/^\d+$/.test(prefixStr)) return false

  if (prefixStr.length > 1 && prefixStr.startsWith('0'))
        return false
  const prefix = Number(prefixStr)
  const version = isIP(ip)
  if (version === 4) return prefix >= 0 && prefix <= 32   // IPv4: /0 to /32
  if (version === 6) return prefix >= 0 && prefix <= 128  // IPv6: /0 to /128
  return false
}

export function IsCidr(validationOption : ValidationOptions) : PropertyDecorator
{
    return ValidateBy(
        {
            name : 'isCidr' ,
            validator :
            {
                validate : (value) => isValidCidr(value),
                defaultMessage : () => 'Each IP range must be a valid IPv4 or IPv6 CIDR block (e.g. 196.200.0.0/16 or 2001:db8::/32)',
            }
        },
        validationOption
    )
}


export class UpdateLocationRuleRequestDto implements UpdateLocationRule
{
    @IsBoolean({ message: 'mapEnabled must be a boolean' })
    mapEnabled!: boolean

    @ValidateIf((o : UpdateLocationRuleRequestDto) => o.mapEnabled)
    @IsNotEmpty()
    @IsNumber({}, { message: 'centerLat must be a valid number' })
    @Min(-90, { message: 'centerLat must be between -90 and 90' })
    @Max(90, { message: 'centerLat must be between -90 and 90' })
    centerLat?: number | null

    @ValidateIf((o : UpdateLocationRuleRequestDto) => o.mapEnabled)
    @IsNotEmpty()
    @IsNumber({}, { message: 'centerLng must be a valid number' })
    @Min(-180, { message: 'centerLng must be between -180 and 180' })
    @Max(180, { message: 'centerLng must be between -180 and 180' })
    centerLng?: number | null

    @ValidateIf((o : UpdateLocationRuleRequestDto) => o.mapEnabled)
    @IsNotEmpty()
    @IsInt({ message: 'radiusM must be an integer' })
    @Min(50, { message: 'radiusM must be at least 50 meters' })
    @Max(500, { message: 'radiusM must be at most 500 meters' })
    radiusM?: number | null

    @IsBoolean({ message: 'networkEnabled must be a boolean' })
    networkEnabled!: boolean

    @ValidateIf((o : UpdateLocationRuleRequestDto) => o.networkEnabled)
    @IsNotEmpty()
    @IsArray({ message: 'ipRanges must be an array' })
    @ArrayNotEmpty({ message: 'At least one IP range is required when network verification is enabled.' })
    @IsString({ each: true, message: 'Each IP range must be a string' })
    @IsCidr({each : true})
    ipRanges?: string[]

    @IsBoolean({ message: 'roomCodeEnabled must be a boolean' })
    roomCodeEnabled!: boolean
}
