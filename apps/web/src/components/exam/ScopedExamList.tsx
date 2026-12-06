import { useEffect, useState, type ReactNode } from 'react'
import type { TeacherExamListItem } from '@evalune/contracts'
import { Button, EmptyState, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { formatShortMoment } from '@/components/exam/exam-dates'
import { useCurrentOrganization } from '@/features/organizations/current-organization'
import { StatusPage } from '@/features/public/StatusPage'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'

export type ReadScopedExams = (organizationId: string, userId: string, signal: AbortSignal) => Promise<TeacherExamListItem[]>

type Load =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; exams: TeacherExamListItem[] }
  | { key: string; status: 'error'; inaccessible: boolean }

/** A sidebar index page (design ScopedList): some of the teacher's exams, each with its next step. */
export function ScopedExamList({ eyebrow, title, description, read, actions }: {
  eyebrow: string
  title: string
  description: string
  read: ReadScopedExams
  actions: (exam: TeacherExamListItem) => ReactNode
}) {
  const organization = useCurrentOrganization()
  const { state } = useSession()
  const userId = state.status === 'signed-in' ? state.session.user.id : undefined
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify([getAuthenticationGeneration().id, organization?.id, userId, attempt])
  const [load, setLoad] = useState<Load>({ key: '', status: 'loading' })

  useEffect(() => {
    if (!organization || !userId) return
    const controller = new AbortController()
    read(organization.id, userId, controller.signal).then(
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
      <title>{`${title} · Evalune`}</title>
      <PageHeader eyebrow={eyebrow} title={title} description={description} />
      <Panel padded={false}>
        {!organization
          ? <NoOrganization />
          : <Content load={visible} actions={actions} onRetry={() => setAttempt((value) => value + 1)} />}
      </Panel>
    </div>
  )
}

function Content({ load, actions, onRetry }: {
  load: Load
  actions: (exam: TeacherExamListItem) => ReactNode
  onRetry: () => void
}) {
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
      {load.exams.map((exam) => <ExamRow key={exam.id} exam={exam} actions={actions(exam)} />)}
    </ul>
  )
}

function ExamRow({ exam, actions }: { exam: TeacherExamListItem; actions: ReactNode }) {
  const date = exam.windowStartsAt ? formatShortMoment(exam.windowStartsAt) : 'Not scheduled'
  const submitted = `${exam.submittedAttemptCount}/${exam.eligibleInvitationCount} submitted`
  return (
    <li className="flex flex-wrap items-center gap-4 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere text-[15px] font-semibold text-ink">{exam.title}</p>
        <p className="text-meta text-muted">{date} · {submitted}</p>
      </div>
      <ExamStatusChip status={exam.status} />
      <div className="flex flex-wrap gap-2">{actions}</div>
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
