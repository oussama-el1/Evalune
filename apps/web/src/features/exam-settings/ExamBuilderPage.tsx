import { useEffect, useState } from 'react'
import { useMatch, useParams } from 'react-router'
import { ExamBasicsEditor, type SavedBasics } from './ExamBasicsPage'
import { ExamDeliveryPage } from './ExamDeliveryPage'
import { ExamResultsPage } from './ExamResultsPage'
import { ExamSchedulePage } from './ExamSchedulePage'
import { examStepPattern, type ExamEditorStep } from './exam-editor-navigation'
import { useExamHydration, type PersistedExamEditor } from './exam-hydration'

export const examBuilderRoutes = [
  { path: 'teacher/exams/new', element: null },
  { path: examStepPattern('basics').slice(1), element: null },
  { path: examStepPattern('schedule').slice(1), element: null },
  { path: examStepPattern('delivery').slice(1), element: null },
  { path: examStepPattern('results').slice(1), element: null },
]

export function ExamBuilderPage() {
  const { examId } = useParams<'examId'>()
  const routeStep = useMatch('/teacher/exams/:examId/edit/:step')?.params.step?.toLowerCase()
  const step = routeStep === 'schedule' || routeStep === 'delivery' || routeStep === 'results' ? routeStep : 'basics'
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
  const { state, retry, invalidate } = useExamHydration(examId)
  const [currentStep, setCurrentStep] = useState(step)
  const [readOnEntry, setReadOnEntry] = useState(false)
  const [writing, setWriting] = useState(false)

  if (step !== currentStep) {
    setCurrentStep(step)
    if (writing || state.status === 'invalidated') setReadOnEntry(true)
  }

  useEffect(() => {
    if (!readOnEntry || writing) return
    retry()
    setReadOnEntry(false)
  }, [readOnEntry, retry, writing])

  const hydration: PersistedExamEditor = {
    state: readOnEntry ? { status: 'loading', examId } : state,
    retry,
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

  if (step === 'results') return <ExamResultsPage examId={examId} hydration={hydration} />
  if (step === 'delivery') return <ExamDeliveryPage examId={examId} hydration={hydration} />
  if (step === 'schedule') return <ExamSchedulePage examId={examId} hydration={hydration} />
  return <ExamBasicsEditor examId={examId} initial={initial} hydration={hydration} />
}
