/** Provider alias for the existing gateway's lease verifier. */
export const EXAM_CONNECTION_OWNERSHIP = Symbol('EXAM_CONNECTION_OWNERSHIP')

export type ExamConnectionProof = { token: string | undefined; sessionId: string }
export interface ExamConnectionOwnership {
  assertOwnership(attemptId: string, studentId: string, proof?: ExamConnectionProof): void
}
