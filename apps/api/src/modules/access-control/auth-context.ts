import type { AccessProfile } from '../users/users.types'
import type { ExamAccessInfo } from '../exams/exams.service'
import { AttemptStatus, ExamInvitationStatus, ExamStatus } from '../../generated/prisma/browser'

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
      attempt ?: { id: string, examId: string  , status: AttemptStatus , exam ?: { status?: ExamStatus } }
      examInvitation ?: { id : string , status: ExamInvitationStatus }
    }
  }
}
