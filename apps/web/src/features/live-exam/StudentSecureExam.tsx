import { Link, useParams } from 'react-router'
import type { StudentExam } from '@evalune/contracts'
import { Button, Notice, Spinner } from '@evalune/ui'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { NotFoundPage } from '@/features/public/SystemPages'
import { LoadError } from './StudentDashboardPage'
import { QuestionNavigation } from './QuestionNavigation'
import { useStudentExams } from './student-exams-api'
import { useExamFullscreen } from './use-exam-fullscreen'
import { usePreparedAttempt } from './usePreparedAttempt'

export function StudentSecureExam() {
  const { examId = '' } = useParams()
  const { state } = useSession()
  const { load, retry } = useStudentExams()
  if (load.kind === 'idle') return null
  if (load.kind === 'loading') return <div role="status" className="p-8 text-muted"><Spinner /> Loading your exam…</div>
  if (load.kind === 'error') return <LoadError onRetry={retry} />
  const exam = load.exams.find((item) => item.id === examId)
  if (!exam) return <NotFoundPage />
  if (exam.myStatus !== 'joined' || !['published', 'open'].includes(exam.status)) return <NotFoundPage />
  const studentId = state.status === 'signed-in' ? state.session.user.id : ''
  const generation = getAuthenticationGeneration()
  return <SecureContent key={`${examId}:${studentId}:${generation.id}`} exam={exam} />
}

export function SecureContent({ exam }: { exam: StudentExam }) {
  const { load, retry } = usePreparedAttempt(exam.id)
  const fullscreen = useExamFullscreen()

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6">
      <title>{`${exam.title} · Secure exam · Evalune`}</title>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-5 py-4">
        <div><p className="text-meta text-muted">Secure exam</p><h1 className="text-section font-semibold">{exam.title}</h1></div>
        <div className="flex items-center gap-4"><span className="font-mono text-meta text-muted">Time unavailable</span><Button disabled>Submit unavailable</Button></div>
      </header>
      {load.kind === 'error' && <Notice tone="error" title={load.title} action={<Button onClick={retry}>Retry</Button>}>{load.message}</Notice>}
      {load.kind === 'loading' && <div role="status" className="flex items-center gap-2 text-muted"><Spinner /> Verifying your attempt…</div>}
      {load.kind === 'ready' && (
        <>
          {load.value.status !== 'in_progress' ? (
            <Notice title="Exam has not started">Complete the required checks in the <Link className="underline" to={`/student/exams/${exam.id}/waiting`}>waiting room</Link>. This route cannot start your attempt.</Notice>
          ) : !fullscreen.active ? (
            <Notice tone="warning" title="Fullscreen required" action={<Button onClick={() => void fullscreen.enter()}>Enter fullscreen</Button>}>
              Question content stays hidden outside fullscreen. Your server attempt remains in progress.
            </Notice>
          ) : null}
          {fullscreen.error && <div className="mt-4"><Notice tone="error" title="Fullscreen unavailable">{fullscreen.error}</Notice></div>}
          {load.value.status === 'in_progress' && fullscreen.active && (
            <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
              <main className="px-2 py-6">
                <h2 className="text-section font-semibold">Questions unavailable</h2>
                <p className="mt-2 text-[14px] text-muted">This attempt exists, but the server has not supplied student-safe frozen question content. No answers can be entered or saved here yet.</p>
              </main>
              <aside><QuestionNavigation ids={[]} currentId={null} onSelect={() => {}} onPrevious={() => {}} onNext={() => {}} /></aside>
            </div>
          )}
        </>
      )}
    </div>
  )
}
