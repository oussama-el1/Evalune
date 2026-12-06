import { LinkButton } from '@/components/LinkButton'
import { ScopedExamList } from '@/components/exam/ScopedExamList'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { readManageableExams } from './invitations-index-data'

/** /teacher/invitations: the teacher's Open and Published exams, each with a way to its invitations. */
export function TeacherInvitationsIndex() {
  return (
    <ScopedExamList
      eyebrow="Run"
      title="Invitations"
      description="Manage who can join each published or open exam."
      read={readManageableExams}
      actions={(exam) => (
        <LinkButton size="sm" to={`${examOverviewPath(exam.id)}/invitations`}>
          Manage<span className="sr-only"> invitations for {exam.title}</span>
        </LinkButton>
      )}
    />
  )
}
