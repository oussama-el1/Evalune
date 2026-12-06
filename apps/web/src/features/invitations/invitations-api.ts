import type {
  ExamInvitation,
  ExamInvitationList,
  ExamJoinLink,
  InviteStudentsResult,
  JoinExamResult,
  PublicExamSummary,
  UpdateExamJoinLinkRequest,
} from '@evalune/contracts'
import { api } from '@/lib/api'

const joinPath = (code: string) => `/public/exams/join/${encodeURIComponent(code)}`
const examPath = (examId: string) => `/exams/${encodeURIComponent(examId)}`
const rowPath = (examId: string, invitationId: string, action: string) =>
  `${examPath(examId)}/invitations/${encodeURIComponent(invitationId)}/${action}`

export const invitationsApi = {
  publicSummary: (code: string, invitationId: string | null) => {
    const query = invitationId ? `?i=${encodeURIComponent(invitationId)}` : ''
    return api<PublicExamSummary>(`${joinPath(code)}${query}`)
  },
  join: (code: string) => api<JoinExamResult>(joinPath(code), { method: 'POST' }),

  list: (examId: string) => api<ExamInvitationList>(`${examPath(examId)}/invitations`),
  invite: (examId: string, emails: string[]) =>
    api<InviteStudentsResult>(`${examPath(examId)}/invitations/bulk`, { method: 'POST', body: { emails } }),
  inviteContacts: (examId: string, userIds: string[]) =>
    api<InviteStudentsResult>(`${examPath(examId)}/invitations/contacts`, { method: 'POST', body: { userIds } }),
  approve: (examId: string, invitationId: string) => api<ExamInvitation>(rowPath(examId, invitationId, 'approve'), { method: 'POST' }),
  deny: (examId: string, invitationId: string) => api<ExamInvitation>(rowPath(examId, invitationId, 'deny'), { method: 'POST' }),
  resend: (examId: string, invitationId: string) => api<ExamInvitation>(rowPath(examId, invitationId, 'resend'), { method: 'POST' }),
  revoke: (examId: string, invitationId: string) => api<ExamInvitation>(rowPath(examId, invitationId, 'revoke'), { method: 'POST' }),

  joinLink: (examId: string) => api<ExamJoinLink>(`${examPath(examId)}/join-link`),
  saveJoinLink: (examId: string, body: UpdateExamJoinLinkRequest) =>
    api<ExamJoinLink>(`${examPath(examId)}/join-link`, { method: 'PUT', body }),
}
