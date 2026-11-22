import type { JoinExamResult, PublicExamSummary } from '@evalune/contracts'
import { api } from '@/lib/api'

const joinPath = (code: string) => `/public/exams/join/${encodeURIComponent(code)}`

export const invitationsApi = {
  publicSummary: (code: string, invitationId: string | null) => {
    const query = invitationId ? `?i=${encodeURIComponent(invitationId)}` : ''
    return api<PublicExamSummary>(`${joinPath(code)}${query}`)
  },
  join: (code: string) => api<JoinExamResult>(joinPath(code), { method: 'POST' }),
}
