import { Type } from "class-transformer";
import { IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";



export class QueryAuditEventsDto
{

    @IsOptional() @IsUUID()
    actorId?: string

    @IsOptional() @MaxLength(100) @IsString()
    action ?: string;

    @IsOptional() @MaxLength(50) @IsString()
    targetType?: string

    @IsOptional()  @MaxLength(100) @IsString()
    targetId?: string

    @IsOptional() @IsUUID()
    organizationId?: string

    @IsOptional() @MaxLength(100) @IsString()
    q ?: string

    @IsOptional()  @IsISO8601()
    from?: string
    @IsOptional()  @IsISO8601()
    to?: string

    @IsOptional()  @Type(() => Number) @Min(1) @IsInt()
    page = 1
    @IsOptional()  @Type(() => Number)  @Max(100)  @Min(1) @IsInt()
    pageSize = 25

}
