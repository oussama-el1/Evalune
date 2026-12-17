import type { OAuthProvider, PlatformRole, UserStatus } from "@evalune/contracts"
import { Transform, Type } from 'class-transformer'
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator'




const PLATFORM_ROLES : PlatformRole[]= ['admin', 'teacher', 'student']

const USER_STATUSES : UserStatus[] = ['active', 'suspended']

const AUTH_PROVIDERS  = ['email', 'google', 'forty_two'] as const satisfies readonly ('email' | OAuthProvider)[]

export type AdminUserSortField = 'name' | 'lastSeenAt' | 'createdAt'
type sortDir = 'asc' | 'desc'


const SORT_FIELDS : AdminUserSortField[] = ['name', 'lastSeenAt', 'createdAt']

const SORT_DIRS  : sortDir[] = ['asc', 'desc']


export class QueryAdminUsersDto
{
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString()
    @MaxLength(100)
    q?: string


    @IsOptional()
    @IsIn(PLATFORM_ROLES)
    role?: PlatformRole

    @IsOptional()
    @IsIn(USER_STATUSES)
    status?: UserStatus

    @IsOptional()
    @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
    @IsBoolean()
    emailVerified?: boolean

    @IsOptional()
    @IsIn(AUTH_PROVIDERS)
    provider?: 'email' | OAuthProvider


     @IsOptional()
     @IsIn(SORT_FIELDS)
    sortBy : AdminUserSortField = 'createdAt'

    /** Defaults to newest first for dates and A to Z for names. */
    @IsOptional()
    @IsIn(SORT_DIRS)
    sortDir ?: sortDir

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page = 1
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    pageSize = 25

}
