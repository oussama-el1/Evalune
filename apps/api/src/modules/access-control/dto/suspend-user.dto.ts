import type { SuspendUserRequest } from "@evalune/contracts";
import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";





export   class SuspendUserDto implements SuspendUserRequest
{
    @Transform(({value}) => (typeof value === 'string' ? value.trim() : value))
    @MaxLength(500, { message: 'Use 500 characters at most.' })
    @IsNotEmpty({ message: 'Enter a reason.' })
    @IsString({ message: 'Enter a reason.' })
    reason !: string
}
