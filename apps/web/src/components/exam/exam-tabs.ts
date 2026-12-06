import type { ExamStatus } from '@evalune/contracts'

export type ExamTabId = 'overview' | 'invitations' | 'monitor' | 'grading' | 'results' | 'analytics'

export interface ExamTab {
  id: ExamTabId
  label: string
  path: string
  built: boolean
}

export const EXAM_TABS: ExamTab[] = [
  { id: 'overview', label: 'Overview', path: '', built: true },
  { id: 'invitations', label: 'Invitations', path: '/invitations', built: true },
  { id: 'monitor', label: 'Live monitor', path: '/monitor', built: true },
  { id: 'grading', label: 'Grading', path: '/grading', built: true },
  { id: 'results', label: 'Results', path: '/results', built: true },
  { id: 'analytics', label: 'Analytics', path: '/analytics', built: true },
]

const BEFORE_RESULTS: ExamStatus[] = ['draft', 'published', 'open']

export const integrityReviewPath = '/teacher/exams/integrity'

export function examOverviewPath(examId: string): string {
  return `/teacher/exams/${encodeURIComponent(examId)}`
}

export function examMonitorPath(examId: string): string {
  return `${examOverviewPath(examId)}/monitor`
}

export function examPublicationSuccessPath(examId: string): string {
  return `${examOverviewPath(examId)}/published`
}

export function examMonitorPath(examId: string): string {
  return `${examOverviewPath(examId)}/monitor`
}

export function examTabPath(examId: string, tab: ExamTab): string {
  return `${examOverviewPath(examId)}${tab.path}`
}

export function tabUnavailableReason(tab: ExamTab, status: ExamStatus): string | null {
  if (!tab.built) return 'Not built yet'
  if (tab.id === 'overview' && status === 'draft') return 'Available after publication'
  if (tab.id === 'monitor' && status === 'draft') return 'Available after publication'
  if (tab.id === 'results' && BEFORE_RESULTS.includes(status)) return 'Available once the exam is closed'
  return null
}

export function isTabBuilt(id: ExamTabId): boolean {
  return EXAM_TABS.some((tab) => tab.id === id && tab.built)
}
