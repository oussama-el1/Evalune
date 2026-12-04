import { useCallback, useState } from 'react'
import type { TeacherExamListItem } from '@evalune/contracts'
import { Button, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { ExamStatusChip } from '@/components/exam/ExamStatusChip'
import { examMonitorPath } from '@/components/exam/exam-tabs'
import { examStepPath } from '@/features/exam-settings/exam-builder-steps'
import { readTeacherExamList } from '@/features/search/exams-index/exams-index-api'
import { useLiveRead, useLiveTeacherScope } from './use-live-read'

type LiveFilter = 'open' | 'published'
const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function TeacherLiveSessions() {
  const scope = useLiveTeacherScope()
  const [status, setStatus] = useState<LiveFilter>('open')
  if (!scope) return null
  return (
    <>
      <title>Live sessions · Evalune</title>
      <PageHeader eyebrow="Run" title="Live sessions" description="Open and published exams you own in this organization." />
      {scope.organization ? (
        <Panel title="Exams" padded={false}>
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <label htmlFor="live-session-status" className="text-body font-medium">Exam status</label>
            <select id="live-session-status" className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-body"
              value={status} onChange={(event) => setStatus(event.target.value === 'published' ? 'published' : 'open')}>
              <option value="open">Open</option>
              <option value="published">Published</option>
            </select>
          </div>
          <SessionPages key={`${scope.key}:${status}`} organizationId={scope.organization.id} userId={scope.user.id} status={status} />
        </Panel>
      ) : <ChooseOrganization />}
    </>
  )
}

function SessionPages({ organizationId, userId, status }: { organizationId: string; userId: string; status: LiveFilter }) {
  const [page, setPage] = useState(1)
  return <SessionPage key={page} organizationId={organizationId} userId={userId} status={status} page={page} setPage={setPage} />
}

function SessionPage({ organizationId, userId, status, page, setPage }: {
  organizationId: string; userId: string; status: LiveFilter; page: number; setPage: (page: number) => void
}) {
  const load = useCallback((signal: AbortSignal) =>
    readTeacherExamList(organizationId, userId, { q: '', status, sort: 'newest', page }, signal),
  [organizationId, userId, status, page])
  const { data, error, online, refreshing, refresh } = useLiveRead(load, 30_000)
  const canNavigate = !!data && online && !error

  if (!data && online && (refreshing || !error)) return <Loading />
  return (
    <>
      {(!online || error) && <ListError online={online} error={error} retry={refresh} busy={refreshing} cached={!!data} />}
      {data && (
        <>
          <SessionRows exams={data.items} canNavigate={canNavigate}
            empty={page > data.meta.pageCount ? 'This page is no longer available.' : status === 'open' ? 'No open exams.' : 'No published exams.'} />
          {data.meta.pageCount > 1 || page > 1 ? (
            <nav aria-label="Live exam pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
              <p className="text-meta text-muted">{page > data.meta.pageCount ? 'Page unavailable' : `Page ${page} of ${data.meta.pageCount}`}</p>
              <div className="flex gap-2">
                <Button size="sm" disabled={page <= 1 || !canNavigate} onClick={() => setPage(Math.min(page - 1, data.meta.pageCount))}>Previous page</Button>
                <Button size="sm" disabled={page >= data.meta.pageCount || !canNavigate} onClick={() => setPage(page + 1)}>Next page</Button>
              </div>
            </nav>
          ) : null}
        </>
      )}
    </>
  )
}

export function TeacherDashboard() {
  const scope = useLiveTeacherScope()
  if (!scope) return null
  return (
    <div className="space-y-5">
      <title>Teacher dashboard · Evalune</title>
      <PageHeader title={`Welcome, ${scope.user.name}`} description={scope.organization?.name}
        actions={<><LinkButton to="/teacher/questions">Question bank</LinkButton><LinkButton variant="primary" icon="plus" to="/teacher/exams/new">Create exam</LinkButton></>} />
      {scope.organization ? <DashboardExams key={scope.key} organizationId={scope.organization.id} userId={scope.user.id} /> : <ChooseOrganization />}
    </div>
  )
}

function DashboardExams({ organizationId, userId }: { organizationId: string; userId: string }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const read = (status: 'open' | 'published' | 'draft') =>
      readTeacherExamList(organizationId, userId, { q: '', status, sort: 'newest', page: 1 }, signal)
    const [open, published, drafts] = await Promise.all([read('open'), read('published'), read('draft')])
    return { open, published, drafts }
  }, [organizationId, userId])
  const { data, online, error, refreshing, refresh } = useLiveRead(load)
  if (!data) return online && (refreshing || !error) ? <Loading /> : <ListError online={online} error={error} retry={refresh} busy={refreshing} cached={false} />
  const navigate = online && !error
  const openIds = new Set(data.open.items.map((exam) => exam.id))
  const published = data.published.items.filter((exam) => !openIds.has(exam.id))
  return (
    <>
      {!navigate && <ListError online={online} error={error} retry={refresh} busy={refreshing} cached />}
      <dl className="grid gap-4 sm:grid-cols-3">
        <DashboardCount label="Open" count={data.open.meta.total} />
        <DashboardCount label="Published" count={data.published.meta.total} />
        <DashboardCount label="Drafts" count={data.drafts.meta.total} />
      </dl>
      <Panel title="Open and published exams" padded={false}
        actions={<LinkButton size="sm" variant="tertiary" to="/teacher/live">Live sessions</LinkButton>}>
        <SessionRows exams={[...data.open.items.slice(0, 3), ...published.slice(0, 3)]}
          canNavigate={navigate} empty="No open or published exams." />
      </Panel>
      <Panel title="Drafts" padded={false}
        actions={<LinkButton size="sm" variant="tertiary" to="/teacher/exams?status=draft">All drafts</LinkButton>}>
        <SessionRows exams={data.drafts.items.slice(0, 3)} canNavigate={navigate} empty="No draft exams." />
      </Panel>
    </>
  )
}

function DashboardCount({ label, count }: { label: string; count: number }) {
  return <div className="rounded-xl border border-line bg-surface p-4"><dt className="text-meta text-muted">{label}</dt><dd className="text-title tabular-nums">{count}</dd></div>
}

function SessionRows({ exams, canNavigate, empty }: { exams: readonly TeacherExamListItem[]; canNavigate: boolean; empty: string }) {
  if (!exams.length) return <p className="px-5 py-8 text-center text-body text-muted">{empty}</p>
  return (
    <ul className="divide-y divide-line">
      {exams.map((exam) => (
        <li key={exam.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="min-w-0">
            <p className="wrap-anywhere font-medium text-ink">{exam.title}</p>
            <p className="text-meta text-muted">
              {exam.windowStartsAt ? <time dateTime={exam.windowStartsAt}>{dateTime.format(new Date(exam.windowStartsAt))}</time> : 'No scheduled start'}
              {' · '}{exam.type === 'on_site' ? 'On-site' : 'Remote'}
              {exam.status !== 'draft' && <> · {exam.submittedAttemptCount} submitted · {exam.eligibleInvitationCount} invited</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <ExamStatusChip status={exam.status} />
            {canNavigate && (exam.status === 'draft' ? (
              <LinkButton size="sm" to={examStepPath(exam.id, 'basics')}>
                <span aria-hidden="true">Continue</span><span className="sr-only">Continue {exam.title}</span>
              </LinkButton>
            ) : (
              <LinkButton size="sm" to={examMonitorPath(exam.id)}>
                <span aria-hidden="true">Open monitor</span><span className="sr-only">Open monitor for {exam.title}</span>
              </LinkButton>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}

function Loading() {
  return <div role="status" className="flex items-center gap-2 p-5"><Spinner /> Loading exams…</div>
}

function ChooseOrganization() {
  return <Notice tone="info" title="Choose an organization">Select an organization to see its exams.</Notice>
}

function ListError({ online, error, retry, busy, cached }: {
  online: boolean; error: unknown; retry: () => void; busy: boolean; cached: boolean
}) {
  return (
    <Notice tone="error" title={online ? 'Could not refresh exams' : 'Connection lost'}
      action={<Button size="sm" disabled={!online || busy} onClick={retry}>Retry</Button>}>
      {cached ? 'Showing the last verified list.' : online && error instanceof Error ? error.message : 'Reconnect to load your exams.'}
    </Notice>
  )
}
