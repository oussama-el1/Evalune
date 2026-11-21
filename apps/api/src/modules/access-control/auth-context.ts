import type { AccessProfile } from '../users/users.types'
import type { ExamAccessInfo } from '../exams/exams.service'

/**  */
export interface AuthContext extends AccessProfile {
  userId: string
}

declare global {
  namespace Express {
    interface Request {
      /** Set by the AuthGuard for non-public route. */
      auth?: AuthContext
      exam ?: ExamAccessInfo
    }
  }
}
