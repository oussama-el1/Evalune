import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator'
import type { ContactRoleFilter } from '@evalune/contracts'

const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value)

const ROLES: ContactRoleFilter[] = ['student', 'teacher']

/** `GET /contacts?query=&role=&cursor=` */
export class ListContactsDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: 'Type part of a name.' })
  @MaxLength(100, { message: 'Use 100 characters at most.' })
  query?: string

  @IsOptional()
  @IsIn(ROLES, { message: 'Choose student or teacher.' })
  role?: ContactRoleFilter

  @IsOptional()
  @IsString({ message: 'This page link is not valid. Reload the list.' })
  @MaxLength(200, { message: 'This page link is not valid. Reload the list.' })
  cursor?: string
}
