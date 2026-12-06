import type { ExamType } from '@evalune/contracts'

export const examBuilderSteps = [
  { id: 'basics', label: 'Basics', implemented: true },
  { id: 'source', label: 'Add questions', implemented: true },
  { id: 'upload', label: 'Import upload', implemented: true },
  { id: 'preview', label: 'Import preview', implemented: true },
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

// Import and manual authoring are side trips from "Add questions"; the main flow skips them.
const sideSteps: readonly ExamEditorStep[] = ['upload', 'preview', 'manual']

export function adjacentExamStep(step: ExamEditorStep, offset: -1 | 1, type?: ExamType): ExamEditorStep | undefined {
  if (step === 'upload') return offset < 0 ? 'source' : 'preview'
  if (step === 'preview') return offset < 0 ? 'upload' : 'schedule'
  const steps = implementedExamSteps.filter(({ id }) => isExamStepVisible(id, type) && (id === step || !sideSteps.includes(id)))
  const index = steps.findIndex((item) => item.id === step)
  if (index < 0) return undefined
  return steps[index + offset]?.id
}
