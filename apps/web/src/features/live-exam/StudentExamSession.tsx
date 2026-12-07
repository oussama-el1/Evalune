import { createContext, useContext } from 'react'
import { Outlet, useLocation, useMatch, useParams } from 'react-router'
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
  if (auth.ended) return null
  return <ExamScope key={JSON.stringify([state.session.user.id, auth.id, examId])} examId={examId} />
}

function ExamScope({ examId }: { examId: string }) {
  const { pathname } = useLocation()
  // Location also has an attemptId parameter. Only Secure Exam can own an active connection.
  const attemptId = useMatch('/student/exams/:examId/secure/:attemptId?')?.params.attemptId
  const attempt = useAttemptSession(examId, pathname)
  const fullscreen = useExamFullscreen()
  const observed = attempt.snapshot?.kind === 'session' && attempt.snapshot.value.attemptId === attemptId
    ? attempt.snapshot.value : null
  const connection = useExamConnection(attemptId, observed?.status, attempt.reconcileAnswers)
  return <ExamSession.Provider value={{ attempt, fullscreen, connection }}><Outlet /></ExamSession.Provider>
}

type ExamSessionContext = {
  connection: ReturnType<typeof useExamConnection>
  attempt: ReturnType<typeof useAttemptSession>
  fullscreen: ReturnType<typeof useExamFullscreen>
}

const ExamSession = createContext<ExamSessionContext | null>(null)

export function useExamSession() {
  const session = useContext(ExamSession)
  if (!session) throw new Error('StudentExamSession is required.')
  return session
}

export function secureExamPath(examId: string, attemptId: string) {
  return `/student/exams/${encodeURIComponent(examId)}/secure/${encodeURIComponent(attemptId)}`
}
