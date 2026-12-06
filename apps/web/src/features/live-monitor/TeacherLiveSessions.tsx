import type { TeacherExamListItem } from '@evalune/contracts'
import { LinkButton } from '@/components/LinkButton'
import { ScopedExamList } from '@/components/exam/ScopedExamList'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { monitorPath, readLiveSessions, roomCodePath } from './live-sessions-data'

/** /teacher/live: exams open right now or starting today (design TeacherLiveSessions, E19). */
export function TeacherLiveSessions() {
  return (
    <ScopedExamList
      eyebrow="Run"
      title="Live sessions"
      description="Exams open right now or starting today."
      read={readLiveSessions}
      actions={(exam) => <SessionActions exam={exam} />}
    />
  )
}

function SessionActions({ exam }: { exam: TeacherExamListItem }) {
  return (
    <>
      {exam.type === 'on_site' && (
        <LinkButton size="sm" icon="monitor" to={roomCodePath(exam.id)}>
          Projector code<span className="sr-only"> for {exam.title}</span>
        </LinkButton>
      )}
      {exam.status === 'open' ? (
        <LinkButton size="sm" variant="primary" icon="live" to={monitorPath(exam.id)}>
          Open monitor<span className="sr-only"> for {exam.title}</span>
        </LinkButton>
      ) : exam.type === 'remote' && (
        <LinkButton size="sm" to={`${examOverviewPath(exam.id)}/invitations`}>
          Invitations<span className="sr-only"> for {exam.title}</span>
        </LinkButton>
      )}
    </>
  )
}
