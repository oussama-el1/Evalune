import { Transform } from 'class-transformer'
import { IsString, Length } from 'class-validator'
import { UserSearchPolicy } from '../contacts/contact-rules'

const { minLength, maxLength } = UserSearchPolicy

/** `GET /users/search?query=` */
export class SearchUsersDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Type a name or an email.' })
  @Length(minLength, maxLength, { message: `Type at least ${minLength} characters.` })
  query!: string
}
