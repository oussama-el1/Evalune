import { Transform } from 'class-transformer'
import { IsOptional, IsString, MaxLength } from 'class-validator'

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value)

/** `GET /contacts?query=&cursor=` */
export class ListContactsDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Type part of a name.' })
  @MaxLength(100, { message: 'Use 100 characters at most.' })
  query?: string

  @IsOptional()
  @IsString({ message: 'This page link is not valid. Reload the list.' })
  @MaxLength(200, { message: 'This page link is not valid. Reload the list.' })
  cursor?: string
}
