import type { NotifyInput } from '../notifications/notifications.types'
import type { ExamSummary } from '../exams/exams.service'
import { examPath } from './invitation-rules'
import { notificationTitle } from './notification-title'

export type InvitationNotice = Omit<NotifyInput, 'userIds'>

export function approvedNotice(exam: ExamSummary): InvitationNotice {
  return noticeFor(exam, {
    type: 'exam.join_approved',
    title: `You can take ${exam.title}`,
    body: 'The teacher approved your request to join.',
  })
}

export function deniedNotice(exam: ExamSummary): InvitationNotice {
  return noticeFor(exam, {
    type: 'exam.join_denied',
    title: `Request denied: ${exam.title}`,
    body: 'The teacher denied your request to join this exam.',
  })
}

export function revokedNotice(exam: ExamSummary): InvitationNotice {
  return noticeFor(exam, {
    type: 'exam.invitation_revoked',
    title: `Invitation withdrawn: ${exam.title}`,
    body: 'The teacher withdrew your invitation, so you can no longer join this exam.',
  })
}

function noticeFor(exam: ExamSummary, text: { type: string; title: string; body: string }): InvitationNotice {
  return {
    category: 'update',
    type: text.type,
    title: notificationTitle(text.title),
    body: text.body,
    payload: { examId: exam.id },
    ...(exam.code && { targetUrl: examPath(exam.code) }),
  }
}
