import type { ExamType } from '@evalune/contracts'

export const examBuilderSteps = [
  { id: 'basics', label: 'Basics', implemented: true },
  { id: 'source', label: 'Add questions', implemented: true },
  { id: 'upload', label: 'Import upload' },
  { id: 'preview', label: 'Import preview' },
  { id: 'manual', label: 'Question editor', implemented: true },
  { id: 'schedule', label: 'Schedule', implemented: true },
  { id: 'delivery', label: 'Question delivery', implemented: true },
  { id: 'security', label: 'Security', implemented: true },
  { id: 'location', label: 'On-site location', implemented: true, onSiteOnly: true },
  { id: 'results', label: 'Results visibility', implemented: true },
  { id: 'review', label: 'Draft review', implemented: true },
] as const

export const implementedExamSteps = examBuilderSteps.filter((step) => 'implemented' in step)
export type ExamEditorStep = (typeof implementedExamSteps)[number]['id']

export function isExamEditorStep(id: string | undefined): id is ExamEditorStep {
  return implementedExamSteps.some((step) => step.id === id)
}

export const examStepPattern = (step: ExamEditorStep) => `/teacher/exams/:examId/edit/${step}`
export const examStepPath = (examId: string, step: ExamEditorStep) =>
  examStepPattern(step).replace(':examId', encodeURIComponent(examId))

export function isExamStepVisible(step: string, type: ExamType | undefined) {
  const entry = examBuilderSteps.find(({ id }) => id === step)
  return Boolean(entry && (!('onSiteOnly' in entry) || type === 'on_site'))
}

export function adjacentExamStep(step: ExamEditorStep, offset: -1 | 1, type?: ExamType): ExamEditorStep | undefined {
  const steps = implementedExamSteps.filter(({ id }) => isExamStepVisible(id, type))
  const index = steps.findIndex((item) => item.id === step)
  if (index < 0) return undefined
  const adjacent = steps[index + offset]?.id
  // Manual authoring is optional. The main settings flow continues directly to Schedule.
  return adjacent === 'manual' ? steps[index + 2 * offset]?.id : adjacent
}
