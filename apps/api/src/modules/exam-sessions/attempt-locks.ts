import { HttpStatus } from '@nestjs/common'
import { AppError } from '../../common/errors/app-error'
import { Prisma } from '../../generated/prisma/client'

/** Lock the stable parent rows before an Attempt mutation in the caller's transaction. */
export async function lockAttemptParents(tx: Prisma.TransactionClient, attemptId: string): Promise<void> {
  const locator = await tx.attempt.findUnique({ where: { id: attemptId }, select: { examId: true, studentId: true } })
  if (!locator) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Attempt not found.')
  const [exam] = await tx.$queryRaw<{ organization_id: string }[]>`
    SELECT organization_id FROM exams WHERE id = ${locator.examId}::uuid FOR UPDATE
  `
  if (!exam) throw new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'Exam not found.')
  await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${exam.organization_id}::uuid FOR UPDATE`
  await tx.$queryRaw`
    SELECT id FROM exam_invitations WHERE exam_id = ${locator.examId}::uuid
      AND user_id = ${locator.studentId}::uuid ORDER BY id FOR UPDATE
  `
}
