import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router'
import type { PatchDraftExamResponse, PublishedExamOverviewResponse } from '@evalune/contracts'
import { Button, Icon, Notice, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { examStatusLabel } from '@/components/exam/ExamStatusChip'
import { examOverviewPath } from '@/components/exam/exam-tabs'
import { useToast } from '@/components/toast/ToastProvider'
import { useFollowOrganization } from '@/features/organizations/follow-organization'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { getOwnedExam } from './draft-exam-api'
import { examStepPath } from './exam-builder-steps'
import { overviewDate } from './exam-overview-format'
import { PublishedExamOverview } from './PublishedExamOverview'

type OverviewRead =
  | { status: 'loading' }
  | { status: 'ready'; exam: PatchDraftExamResponse | PublishedExamOverviewResponse }
  | { status: 'error'; message: string }

export function ExamOverviewPage() {
  return <OwnedExamPage view="overview" />
}

export function ExamPublicationSuccessPage() {
  return <OwnedExamPage view="publication" />
}

type ExamView = 'overview' | 'publication'

function OwnedExamPage({ view }: { view: ExamView }) {
  const { examId } = useParams<'examId'>()
  const { state } = useSession()
  const authentication = getAuthenticationGeneration()
  if (!examId || state.status !== 'signed-in' || authentication.ended) return null
  return <OwnedExam key={JSON.stringify([examId, state.session.user.id, authentication.id])} examId={examId} view={view} />
}

function OwnedExam({ examId, view }: { examId: string; view: ExamView }) {
  const { state } = useSession()
  const [read, setRead] = useState<OverviewRead>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const request = new AbortController()
    const authentication = getAuthenticationGeneration()
    const current = () => !request.signal.aborted && authentication === getAuthenticationGeneration()
    queueMicrotask(() => {
      if (!current()) return
      void getOwnedExam(examId, request.signal).then(
        (exam) => { if (current()) setRead({ status: 'ready', exam }) },
        (error: unknown) => {
          if (!current()) return
          const message = error instanceof ApiError && [401, 403, 404].includes(error.status)
            ? error.message
            : 'The saved exam could not be loaded. Try again.'
          setRead({ status: 'error', message })
        },
      )
    })
    return () => request.abort()
  }, [examId, attempt])

  const isPublication = view === 'publication'
  if (read.status === 'loading') return (
    <div role="status" className="flex items-center gap-2">
      <Spinner /> {isPublication ? 'Loading published exam…' : 'Loading exam overview…'}
    </div>
  )
  const organization = read.status === 'ready' && state.status === 'signed-in'
    ? state.session.organizations.find(({ id }) => id === read.exam.organizationId)
    : undefined
  if (read.status === 'error' || !organization) return (
    <Notice tone="error" title={isPublication ? 'Published exam unavailable' : 'Exam overview unavailable'}>
      <p>{read.status === 'error' ? read.message : 'You no longer have access to this exam’s organization.'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => { setRead({ status: 'loading' }); setAttempt((value) => value + 1) }}>
          {isPublication ? 'Retry published exam' : 'Retry overview'}
        </Button>
        <LinkButton to="/teacher/exams">Back to exams</LinkButton>
      </div>
    </Notice>
  )
  const { exam } = read
  if (exam.status === 'draft') return <Navigate to={examStepPath(exam.id, 'review')} replace />
  if (isPublication) {
    if (!hasJoinWindow(exam) || !exam.windowStartsAt || !exam.windowEndsAt) {
      return <Navigate to={examOverviewPath(exam.id)} replace />
    }
    return <PublicationSuccess exam={exam} startsAt={exam.windowStartsAt} endsAt={exam.windowEndsAt} />
  }
  return <PublishedExamOverview exam={exam} />
}

function hasJoinWindow(exam: PublishedExamOverviewResponse) {
  const joinableStatus = exam.status === 'published' || exam.status === 'open'
  return joinableStatus && (exam.windowEndsAt === null || Date.parse(exam.windowEndsAt) > Date.now())
}

function useCopyStudentLink(url: string) {
  const toast = useToast()
  return async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast.show({ tone: 'success', title: 'Student link copied' })
    } catch {
      toast.show({ tone: 'error', title: 'Could not copy the student link', body: 'You can select and copy the link directly.' })
    }
  }
}

function PublicationSuccess({ exam, startsAt, endsAt }: { exam: PublishedExamOverviewResponse; startsAt: string; endsAt: string }) {
  const copy = useCopyStudentLink(exam.url)
  useFollowOrganization(exam.organizationId)
  const overviewPath = examOverviewPath(exam.id)

  return (
    <section aria-labelledby="publication-title" className="mx-auto w-full max-w-[620px] py-8 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-leaf-100 text-leaf" aria-hidden="true">
        <Icon name="check" size={26} />
      </span>
      <h1 id="publication-title" className="mt-5 wrap-anywhere text-title font-semibold text-ink">{exam.title} is published</h1>
      <p className="mt-2 text-muted">
        Status: {examStatusLabel(exam.status)}. The start window runs from{' '}
        <time dateTime={startsAt}>{overviewDate.format(new Date(startsAt))}</time> to{' '}
        <time dateTime={endsAt}>{overviewDate.format(new Date(endsAt))}</time>.
      </p>
      <div className="mt-8 flex items-center gap-2 rounded-lg border border-line bg-surface p-2 pl-4">
        <a href={exam.url} className="min-w-0 flex-1 wrap-anywhere text-left font-mono text-body text-ever underline-offset-2 hover:underline">{exam.url}</a>
        <Button className="shrink-0" icon="copy" onClick={() => void copy()}>Copy</Button>
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <LinkButton variant="primary" icon="invite" to={`${overviewPath}/invitations`}>Invite students</LinkButton>
        <LinkButton to={overviewPath}>View exam overview</LinkButton>
      </div>
    </section>
  )
}
