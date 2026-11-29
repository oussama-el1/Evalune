export const examBuilderSteps = [
  { id: 'basics', label: 'Basics', implemented: true },
  { id: 'source', label: 'Add questions', implemented: true },
  { id: 'upload', label: 'Import upload' },
  { id: 'preview', label: 'Import preview' },
  { id: 'manual', label: 'Question editor', implemented: true },
  { id: 'schedule', label: 'Schedule', implemented: true },
  { id: 'delivery', label: 'Question delivery', implemented: true },
  { id: 'security', label: 'Security', implemented: true },
  { id: 'location', label: 'On-site location' },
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

export function adjacentExamStep(step: ExamEditorStep, offset: -1 | 1): ExamEditorStep | undefined {
  const index = implementedExamSteps.findIndex((item) => item.id === step)
  const adjacent = implementedExamSteps[index + offset]?.id
  // Manual authoring is optional. The main settings flow continues directly to Schedule.
  return adjacent === 'manual' ? implementedExamSteps[index + 2 * offset]?.id : adjacent
}
