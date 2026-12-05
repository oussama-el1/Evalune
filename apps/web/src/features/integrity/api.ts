import type { SystemCheckLobbyResponse, SystemCheckRequest, SystemCheckResponse } from '@evalune/contracts'
import { api } from '@/lib/api'

export function getSystemCheckLobby(examId: string): Promise<SystemCheckLobbyResponse> {
  return api(`/exams/${encodeURIComponent(examId)}/system-check-policy`)
}

export  function submitSystemCheck(attemptId: string, body: SystemCheckRequest): Promise<SystemCheckResponse> {
  return api(`/attempts/${encodeURIComponent(attemptId)}/system-checks`, { method: 'POST', body })
}
