import { AuthenticatedUser } from './authenticated-user.interface'





export interface AuthenticatedRequest {
    auth?: AuthenticatedUser
    params ?: Record<string, string>
}
