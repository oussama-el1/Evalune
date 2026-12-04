import { useEffect, useState } from 'react'
import type { TeacherExamListItem } from '@evalune/contracts'
import { Button, EmptyState, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { formatShortMoment } from '@/components/exam/exam-dates'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { readManageableExams } from './invitations-index-data'

type Load =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; exams: TeacherExamListItem[] }
  | { key: string; status: 'error'; inaccessible: boolean }

/** /teacher/invitations: the teacher's Open and Published exams, each with a way to its invitations. */
export function TeacherInvitationsIndex() {
  const organization = useCurrentOrganization()
  const { state } = useSession()
  const userId = state.status === 'signed-in' ? state.session.user.id : undefined
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([getAuthenticationGeneration().id, organization?.id, userId, attempt])
  const [load, setLoad] = useState<Load>({ key: '', status: 'loading' })

  useEffect(() => {
    if (!organization || !userId) return
    const controller = new AbortController()
    readManageableExams(organization.id, userId, controller.signal).then(
      (exams) => { if (!controller.signal.aborted) setLoad({ key, status: 'ready', exams }) },
      (error: unknown) => {
        // A 401 is handled by the session: the page is replaced by the signed-out screen.
        if (controller.signal.aborted || (error instanceof ApiError && error.status === 401)) return
        const inaccessible = error instanceof ApiError && (error.status === 403 || error.status === 404)
        setLoad({ key, status: 'error', inaccessible })
      },
    )
    return () => controller.abort()
  }, [key])

  const visible: Load = load.key === key ? load : { key, status: 'loading' }

  return (
    <div className="w-full min-w-0">
      <title>Invitations · Evalune</title>
      <PageHeader eyebrow="Run" title="Invitations" description="Manage who can join each published or open exam." />
      <Panel padded={false}>
        {!organization ? <NoOrganization /> : <Content load={visible} onRetry={() => setAttempt((value) => value + 1)} />}
      </Panel>
    </div>
  )
}

function Content({ load, onRetry }: { load: Load; onRetry: () => void }) {
  if (load.status === 'loading') {
    return (
      <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 text-ever">
        <Spinner size={24} />
        <p className="text-[14px] text-muted">Loading exams…</p>
      </div>
    )
  }
  if (load.status === 'error') {
    return (
      <StatusPage
        tone="error"
        icon={load.inaccessible ? 'lock' : 'wifi'}
        title={load.inaccessible ? 'Organization unavailable' : "The exams didn't load"}
        body={load.inaccessible
          ? 'You may no longer have access to this organization. Try again or choose another one.'
          : 'Check your connection and try again.'}
        actions={<Button variant="primary" onClick={onRetry}>Retry</Button>}
      />
    )
  }
  if (load.exams.length === 0) {
    return <EmptyState title="Nothing to show" body="Exams appear here as they reach this stage." />
  }
  return (
    <ul className="divide-y divide-line">
      {load.exams.map((exam) => <ExamRow key={exam.id} exam={exam} />)}
    </ul>
  )
}

function ExamRow({ exam }: { exam: TeacherExamListItem }) {
  const date = exam.windowStartsAt ? formatShortMoment(exam.windowStartsAt) : 'Not scheduled'
  const submitted = `${exam.submittedAttemptCount}/${exam.eligibleInvitationCount} submitted`
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere text-[15px] font-semibold text-ink">{exam.title}</p>
        <p className="text-meta text-muted">{date} · {submitted}</p>
      </div>
      <ExamStatusChip status={exam.status} />
      <LinkButton size="sm" to={`${examOverviewPath(exam.id)}/invitations`}>
        Manage<span className="sr-only"> invitations for {exam.title}</span>
      </LinkButton>
    </li>
  )
}

function NoOrganization() {
  return (
    <EmptyState
      title="Choose an organization"
      body="Exams are kept in an organization. Create one or join an existing organization to get started."
      action={<LinkButton variant="primary" to="/teacher/onboarding">Set up an organization</LinkButton>}
    />
  )
}
