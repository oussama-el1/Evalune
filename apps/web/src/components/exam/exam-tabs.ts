import type { ExamStatus } from '@evalune/contracts'

export type ExamTabId = 'overview' | 'invitations' | 'monitor' | 'grading' | 'results' | 'analytics'

export interface ExamTab {
  id: ExamTabId
  label: string
  path: string
  built: boolean
}

export const EXAM_TABS: ExamTab[] = [
  { id: 'overview', label: 'Overview', path: '', built: false },
  { id: 'invitations', label: 'Invitations', path: '/invitations', built: true },
  { id: 'monitor', label: 'Live monitor', path: '/monitor', built: false },
  { id: 'grading', label: 'Grading', path: '/grading', built: false },
  { id: 'results', label: 'Results', path: '/results', built: false },
  { id: 'analytics', label: 'Analytics', path: '/analytics', built: false },
]

const BEFORE_RESULTS: ExamStatus[] = ['draft', 'published', 'open']

export function examTabPath(examId: string, tab: ExamTab): string {
  return `/teacher/exams/${examId}${tab.path}`
}

export function tabUnavailableReason(tab: ExamTab, status: ExamStatus): string | null {
  if (!tab.built) return 'Not built yet'
  if (tab.id === 'monitor' && status !== 'published' && status !== 'open') return 'Only for a published or open exam'
  if (tab.id === 'results' && BEFORE_RESULTS.includes(status)) return 'Available once the exam is closed'
  return null
}

export function isTabBuilt(id: ExamTabId): boolean {
  return EXAM_TABS.some((tab) => tab.id === id && tab.built)
}
