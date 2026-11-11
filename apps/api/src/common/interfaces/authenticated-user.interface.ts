import {UserStatus } from '@evalune/contracts'
import { AuthContext } from '../../modules/access-control/auth-context'
export type PlatformRole = 'admin' | 'teacher' | 'student'

export type MembershipRole = 'owner' | 'member'


// Member 1 need to attach the authenticated user to request.user matching this interface
export interface AuthenticatedUser extends AuthContext
{
   
}
