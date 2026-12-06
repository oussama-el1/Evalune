import { useEffect, useState } from 'react'
import { Navigate, useMatch, useParams } from 'react-router'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { ExamImportPreviewPage } from '@/features/import/ExamImportPreviewPage'
import { ExamImportUploadPage } from '@/features/import/ExamImportUploadPage'
import { useSession } from '@/lib/session'
import { ExamBasicsEditor, type SavedBasics } from './ExamBasicsPage'
import { ExamDeliveryPage } from './ExamDeliveryPage'
import { ExamQuestionWorkflow } from './ExamQuestionsPage'
import { ExamResultsPage } from './ExamResultsPage'
import { ExamReviewPage } from './ExamReviewPage'
import { ExamSchedulePage } from './ExamSchedulePage'
import { TeacherExamWizardLocation } from './TeacherExamWizardLocation'
import { TeacherExamWizardSecurity } from './TeacherExamWizardSecurity'
import { examStepPattern, implementedExamSteps, isExamEditorStep, type ExamEditorStep } from './exam-builder-steps'
import { useExamHydration, type PersistedExamEditor } from './exam-hydration'

export const examBuilderRoutes = [
  { path: 'teacher/exams/new', element: null },
  ...implementedExamSteps.map(({ id }) => ({ path: examStepPattern(id).slice(1), element: null })),
]

export function ExamBuilderPage() {
  const { examId } = useParams<'examId'>()
  const routeStep = useMatch('/teacher/exams/:examId/edit/:step')?.params.step?.toLowerCase()
  const step = isExamEditorStep(routeStep) ? routeStep : 'basics'
  const [created, setCreated] = useState<SavedBasics | null>(null)
  const initial = examId && created?.saved.id === examId ? created : null

  useEffect(() => {
    if (examId && created) setCreated(null)
  }, [examId, created])

  return examId
    ? <PersistedExamBuilder key={examId} examId={examId} initial={initial} step={step} />
    : <ExamBasicsEditor onCreated={setCreated} />
}

function PersistedExamBuilder({ examId, initial, step }: { examId: string; initial: SavedBasics | null; step: ExamEditorStep }) {
  const { state: session } = useSession()
  const userId = session.status === 'signed-in' ? session.session.user.id : undefined
  const { state, retry, invalidate, readKey } = useExamHydration(examId, userId)
  const [currentStep, setCurrentStep] = useState(step)
  const [readOnEntry, setReadOnEntry] = useState(false)
  const [writing, setWriting] = useState(false)

  if (step !== currentStep) {
    setCurrentStep(step)
    if (writing || state.status === 'invalidated' || (step === 'review' && state.status !== 'loading')) {
      setReadOnEntry(true)
    }
  }

  useEffect(() => {
    if (!readOnEntry || writing) return
    retry()
    setReadOnEntry(false)
  }, [readOnEntry, retry, writing])

  const hydration: PersistedExamEditor = {
    state: readOnEntry ? { status: 'loading', examId } : state,
    retry,
    readKey,
    async write(request) {
      setWriting(true)
      // Stop advertising the pair while a write might change its parent token. If the teacher
      // confirms a step change during the write, the next editor waits for it before reading.
      invalidate()
      try {
        return await request()
      } finally {
        setWriting(false)
      }
    },
  }

  if (state.status === 'published') return <Navigate to={examOverviewPath(state.exam.id)} replace />
  if (step === 'review') return <ExamReviewPage examId={examId} hydration={hydration} />
  if (step === 'location') return <TeacherExamWizardLocation examId={examId} hydration={hydration} />
  if (step === 'security') return <TeacherExamWizardSecurity examId={examId} hydration={hydration} />
  if (step === 'results') return <ExamResultsPage examId={examId} hydration={hydration} />
  if (step === 'delivery') return <ExamDeliveryPage examId={examId} hydration={hydration} />
  if (step === 'schedule') return <ExamSchedulePage examId={examId} hydration={hydration} />
  if (step === 'upload') return <ExamImportUploadPage examId={examId} hydration={hydration} />
  if (step === 'preview') return <ExamImportPreviewPage examId={examId} hydration={hydration} />
  if (step === 'source' || step === 'manual') return <ExamQuestionWorkflow examId={examId} step={step} hydration={hydration} />
  return <ExamBasicsEditor examId={examId} initial={initial} hydration={hydration} />
}
