import type { PlatformRole , ChangeUserRoleRequest } from "@evalune/contracts";
import { IsIn } from "class-validator";




const PLATFORM_ROLES : PlatformRole[] = ['admin', 'teacher', 'student']


export class ChangeUserRoleDto implements ChangeUserRoleRequest
{

    @IsIn(PLATFORM_ROLES, {message : 'Choose admin, teacher, or student.'})
    role !: PlatformRole
}
