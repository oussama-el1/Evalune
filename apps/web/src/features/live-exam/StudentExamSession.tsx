import { Outlet, useLocation, useOutletContext, useParams } from 'react-router'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useAttemptSession } from './useAttemptSession'
import { useExamConnection } from './useExamConnection'
import { useExamFullscreen } from './use-exam-fullscreen'

export function StudentExamSession() {
  const { examId } = useParams()
  const { state } = useSession()
  if (!examId || state.status !== 'signed-in') return null
  const auth = getAuthenticationGeneration()
  return <ExamScope key={JSON.stringify([state.session.user.id, auth.id, auth.ended, examId])} examId={examId} />
}

function ExamScope({ examId }: { examId: string }) {
  const { pathname } = useLocation()
  const { attemptId } = useParams()
  const attempt = useAttemptSession(examId, pathname)
  const fullscreen = useExamFullscreen()
  const observed = attempt.snapshot?.kind === 'session' && attempt.snapshot.value.attemptId === attemptId
    ? attempt.snapshot.value : null
  const connection = useExamConnection(attemptId, observed?.status, attempt.reconcileAnswers)
  return <Outlet context={{ attempt, fullscreen, connection } satisfies ExamSessionContext} />
}

type ExamSessionContext = {
  connection: ReturnType<typeof useExamConnection>
  attempt: ReturnType<typeof useAttemptSession>
  fullscreen: ReturnType<typeof useExamFullscreen>
}

export function useExamSession() {
  return useOutletContext<ExamSessionContext>()
}

export function secureExamPath(examId: string, attemptId: string) {
  return `/student/exams/${encodeURIComponent(examId)}/secure/${encodeURIComponent(attemptId)}`
}
