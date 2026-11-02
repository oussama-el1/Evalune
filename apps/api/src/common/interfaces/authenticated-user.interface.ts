export type PlatformRole = 'ADMIN' | 'TEACHER' | 'STUDENT'

export type MembershipRole = 'OWNER' | 'MEMBER'

// Member 1 need to attach the authenticated user to request.user matching this interface
export interface AuthenticatedUser
{
    id: string
    role : PlatformRole

    memberships : {
        organizationId : string
        role : MembershipRole
    }[]

}
