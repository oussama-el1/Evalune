import { Outlet, useLocation, useOutletContext, useParams } from 'react-router'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { useAttemptSession } from './useAttemptSession'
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
  const attempt = useAttemptSession(examId, pathname)
  const fullscreen = useExamFullscreen()
  return <Outlet context={{ attempt, fullscreen } satisfies ExamSessionContext} />
}

type ExamSessionContext = {
  attempt: ReturnType<typeof useAttemptSession>
  fullscreen: ReturnType<typeof useExamFullscreen>
}

export function useExamSession() {
  return useOutletContext<ExamSessionContext>()
}

export function secureExamPath(examId: string, attemptId: string) {
  return `/student/exams/${encodeURIComponent(examId)}/secure/${encodeURIComponent(attemptId)}`
}
