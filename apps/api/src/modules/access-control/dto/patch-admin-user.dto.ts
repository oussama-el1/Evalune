
import { IsOptional } from 'class-validator'
import type { PatchAdminUserRequest } from '@evalune/contracts'
import { IsNameField } from '../../auth/dto/is-name-field.decorator'
import { IsEmailField } from '../../auth/dto/is-email-field.decorator'






export class PatchAdminUserDto implements PatchAdminUserRequest
{

    @IsOptional() @IsNameField()
    name ?: string
    @IsOptional() @IsEmailField()
    email ?: string

}
