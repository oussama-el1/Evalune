import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import type { TeacherExamIntegrityResponse, TeacherIntegrityIndexResponse } from '@evalune/contracts'
import { Button, EmptyState, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { AttemptStatusChip } from '@/components/exam/AttemptStatusChip'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { api, ApiError } from '@/lib/api'
import { useFitToWindow } from '@/lib/useFitToWindow'
import { useSession } from '@/lib/session'
import {
  attemptIntegrityReportPath, examIntegrityPath, formatIntegrityLabel, IntegrityBreadcrumb, IntegrityPagination, IntegritySeverityChip,
} from './integrity-review-ui'

type ListState<T> = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: T }

function useIntegrityList<T>(path: string) {
  const { state: session } = useSession()
  const teacherId = session.status === 'signed-in' ? session.session.user.id : undefined
  const [params, setParams] = useSearchParams()
  const value = params.get('page')
  const requestedPage = value && /^\d+$/.test(value) ? Number(value) : 1
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 1_000_000 ? requestedPage : 1
  const [request, setRequest] = useState(0)
  const url = `${path}?page=${page}&pageSize=25`
  const key = `${teacherId ?? ''}:${url}`
  const [load, setLoad] = useState<{ key: string; request: number; state: ListState<T> }>()

  useEffect(() => {
    const controller = new AbortController()
    api<T>(url, { signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) setLoad({ key, request, state: { status: 'ready', data } })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setLoad({
          key, request, state: { status: 'error', error: error instanceof ApiError ? error.message : 'Try loading the list again.' },
        })
      },
    )
    return () => controller.abort()
  }, [key, request, url])

  return {
    state: load?.key === key && load.request === request ? load.state : { status: 'loading' as const },
    retry: () => setRequest((value) => value + 1),
    setPage: (next: number) => setParams(next === 1 ? {} : { page: String(next) }),
  }
}

const countText = (count: number, singular: string, plural = singular + 's') =>
  `${count.toLocaleString()} ${count === 1 ? singular : plural}`

function Loading({ children }: { children: string }) {
  return (
    <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 text-ever">
      <Spinner size={24} />
      <p className="text-[14px] text-muted">{children}</p>
    </div>
  )
}

function ListError({ title, error, retry }: { title: string; error: string; retry: () => void }) {
  return <Notice tone="error" title={title} action={<Button onClick={retry} size="sm">Retry</Button>}>{error}</Notice>
}

export function TeacherIntegrityIndex() {
  const { state, retry, setPage } = useIntegrityList<TeacherIntegrityIndexResponse>('/teacher/integrity')
  return (
    <>
      <title>Integrity review · Evalune</title>
      <PageHeader title="Integrity" eyebrow="Review" breadcrumb={<IntegrityBreadcrumb />}
        description="Review recorded alerts and similarity evidence before making a decision." />
      {state.status === 'error' ? <ListError title="Could not load integrity exams" error={state.error} retry={retry} /> : (
        <Panel padded={false}>
          {state.status === 'loading' ? <Loading>Loading integrity exams…</Loading> : (
            <>
              {state.data.items.length === 0 ? (
                <EmptyState title={state.data.meta.total ? 'No exams on this page' : 'No exams with integrity activity'}
                  body={state.data.meta.total ? 'Choose a previous page to return to the exam list.' : 'Exams with integrity alerts or escalated similarity cases will appear here.'} />
              ) : (
                <ul className="divide-y divide-line">
                  {state.data.items.map((exam) => (
                    <li key={exam.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                      <div className="min-w-[12rem] flex-1">
                        <Link to={examIntegrityPath(exam.id)} className="break-words text-[15px] font-semibold text-ink hover:text-ever hover:underline">{exam.title}</Link>
                        <p className="text-meta text-muted">
                          {exam.type === 'on_site' ? 'On-site' : 'Remote'} · {countText(exam.alertCount, 'alert')} · {countText(exam.affectedAttemptCount, 'affected attempt')}
                        </p>
                      </div>
                      <ExamStatusChip status={exam.status} />
                      <LinkButton to={examIntegrityPath(exam.id)} size="sm" aria-label={`Review alerts for ${exam.title}`}>Review alerts</LinkButton>
                    </li>
                  ))}
                </ul>
              )}
              <IntegrityPagination meta={state.data.meta} onPage={setPage} />
            </>
          )}
        </Panel>
      )}
    </>
  )
}

export function TeacherExamIntegrity() {
  const { examId } = useParams()
  const { state, retry, setPage } = useIntegrityList<TeacherExamIntegrityResponse>(`/exams/${encodeURIComponent(examId ?? '')}/integrity`)
  if (state.status !== 'ready') {
    return (
      <>
        <title>Exam integrity · Evalune</title>
        <PageHeader title="Exam integrity" breadcrumb={<IntegrityBreadcrumb currentPage="Exam integrity" />} />
        {state.status === 'loading' ? <Panel padded={false}><Loading>Loading affected attempts…</Loading></Panel>
          : <ListError title="Could not load affected attempts" error={state.error} retry={retry} />}
      </>
    )
  }

  const { exam, items, meta } = state.data
  return (
    <>
      <title>{exam.title} · Integrity · Evalune</title>
      <ExamHeader exam={exam} active="grading" breadcrumb={<IntegrityBreadcrumb exam={exam} />} />
      <FitToWindow>
        <Panel title="Affected attempts" padded={false} className="xl:flex xl:min-h-0 xl:flex-col"
          bodyClassName="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col">
          {items.length === 0 ? (
            <EmptyState title={meta.total ? 'No attempts on this page' : 'No affected attempts'}
              body={meta.total ? 'Choose a previous page to return to the attempt list.' : 'Attempts with recorded alerts or escalated similarity cases will appear here.'} />
          ) : (
            <div role="region" aria-label="Affected attempts table" tabIndex={0} className="relative overflow-x-auto xl:min-h-0 xl:flex-1 xl:overflow-y-auto">
              <table className="min-w-full text-left text-[14px]">
                <thead className="sticky top-0 z-10 bg-surface text-muted">
                  <tr>{['Student', 'Status', 'Alerts', 'Highest severity', 'Decision', 'Report'].map((column) => (
                    <th key={column} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{column}</th>
                  ))}</tr>
                </thead>
                <tbody>{items.map((attempt) => (
                  <tr key={attempt.attemptId} className="border-t border-line">
                    <th scope="row" className="min-w-40 px-4 py-3 font-semibold text-ink">{attempt.student.name}</th>
                    <td className="whitespace-nowrap px-4 py-3"><AttemptStatusChip status={attempt.status} /></td>
                    <td className="px-4 py-3 font-mono">{attempt.alertCount.toLocaleString()}</td>
                    <td className="px-4 py-3">{attempt.highestSeverity ? <IntegritySeverityChip severity={attempt.highestSeverity} /> : (
                      <><span aria-hidden="true">—</span><span className="sr-only">No alert severity</span></>
                    )}</td>
                    <td className="whitespace-nowrap px-4 py-3">{attempt.decision ? formatIntegrityLabel(attempt.decision.decision) : <span className="text-muted">No decision</span>}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <LinkButton to={attemptIntegrityReportPath(exam.id, attempt.attemptId)} size="sm" aria-label={`Open report for ${attempt.student.name}`}>Open report</LinkButton>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <IntegrityPagination meta={meta} onPage={setPage} />
        </Panel>
      </FitToWindow>
    </>
  )
}

/** Wide screens: the page fits the window and only the attempts table scrolls. */
function FitToWindow({ children }: { children: ReactNode }) {
  const area = useFitToWindow<HTMLDivElement>({ minHeight: 320 })
  return <div ref={area} className="xl:flex xl:flex-col">{children}</div>
}
