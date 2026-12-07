import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Field, Input, Notice, PageHeader, Panel } from '@evalune/ui'
import type { AnalyticsPlatformStatistics, PlatformSeriesBucket, PlatformStatisticsFilters } from '@evalune/contracts'
import { ApiError } from '@/lib/api'
import { ChartTooltip } from '@/features/analytics/components/ChartTooltip'
import { LiveStatus } from '@/features/analytics/components/LiveStatus'
import { useAnalyticsLive } from '@/features/analytics/useAnalyticsLive'
import '@/features/analytics/styles/analytics.css'
import { getAdminStatistics } from './api'

const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  published: 'Published',
  open: 'Open',
  closed: 'Closed',
  in_review: 'In review',
  results_published: 'Results published',
  cancelled: 'Cancelled',
}

/** Exam statuses in lifecycle order, one colour each (cancelled in the neutral line colour). */
const STATUS_COLORS: Record<string, string> = {
  draft: 'var(--line-strong)',
  published: 'var(--ocean)',
  open: 'var(--chart-2)',
  closed: 'var(--chart-3)',
  in_review: 'var(--signal-ink)',
  results_published: 'var(--chart-1)',
  cancelled: 'var(--chart-4)',
}

const AXIS_TICK = { fontSize: 12, fill: 'var(--muted)' }

function periodLabel(period: string, bucket: PlatformSeriesBucket): string {
  const date = new Date(`${period}T00:00:00.000Z`)
  if (bucket === 'month') return date.toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' })
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

const BUCKET_WORD: Record<PlatformSeriesBucket, string> = { day: 'per day', week: 'per week (Monday start)', month: 'per month' }

function formatPercent(value: number | null): string {
  return value === null ? '–' : `${Math.round(value * 10) / 10}%`
}

function formatAlertType(type: string): string {
  return type.replace(/_/g, ' ').toLowerCase()
}

/** AdminPlatformStatistics (US-40, Advanced analytics dashboard): platform-wide numbers for a date range, live. */
export function AdminStatistics() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo<PlatformStatisticsFilters>(() => ({
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
  }), [params])

  const [stats, setStats] = useState<AnalyticsPlatformStatistics | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [reload, setReload] = useState(0)
  const silent = useRef(false)

  useEffect(() => {
    let cancelled = false
    const refresh = silent.current
    silent.current = false
    getAdminStatistics(filters).then(
      (body) => { if (!cancelled) { setStats(body); setError(null); setUpdatedAt(new Date()) } },
      (cause: unknown) => { if (!cancelled && !refresh) setError(cause) },
    )
    return () => { cancelled = true }
  }, [filters, reload])

  const onLiveChange = useCallback(() => {
    silent.current = true
    setReload((count) => count + 1)
  }, [])
  const live = useAnalyticsLive(onLiveChange, { alwaysPoll: true, pollMs: 5_000 })

  const apply = (next: PlatformStatisticsFilters) => {
    const query = new URLSearchParams()
    if (next.from) query.set('from', next.from)
    if (next.to) query.set('to', next.to)
    setParams(query, { replace: true })
  }

  const fieldErrors = error instanceof ApiError && error.status === 422 ? error.fieldErrors : {}

  return (
    <div className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7">
      <PageHeader
        eyebrow="Overview"
        title="Platform statistics"
        description={stats ? `${stats.from} to ${stats.to} · one point ${BUCKET_WORD[stats.bucket]} · UTC` : 'Platform-wide numbers. No names are shown.'}
        actions={<LiveStatus state={live} updatedAt={updatedAt} />}
      />

      <form className="analytics-filters" onSubmit={(event) => event.preventDefault()}>
        <Field label="From" optional error={fieldErrors.from}>
          <Input type="date" value={filters.from ?? ''} max={filters.to || undefined} onChange={(event) => apply({ ...filters, from: event.target.value || undefined })} />
        </Field>
        <Field label="To" optional error={fieldErrors.to}>
          <Input type="date" value={filters.to ?? ''} min={filters.from || undefined} onChange={(event) => apply({ ...filters, to: event.target.value || undefined })} />
        </Field>
      </form>

      {error !== null && !(error instanceof ApiError && error.status === 422) && (
        <div className="analytics-notice">
          <Notice tone="error" title="Could not load the statistics">
            {stats ? 'The numbers below are the last ones loaded.' : 'Try refreshing the page.'}
          </Notice>
        </div>
      )}

      {!stats ? (
        error === null && <p className="analytics-empty">Loading statistics...</p>
      ) : (
        <StatisticsBody stats={stats} />
      )}
    </div>
  )
}

function StatisticsBody({ stats }: { stats: AnalyticsPlatformStatistics }) {
  const series = stats.series.map((point) => ({ ...point, label: periodLabel(point.period, stats.bucket) }))
  const sum = (pick: (point: (typeof series)[number]) => number) => series.reduce((total, point) => total + pick(point), 0)
  const newAccounts = sum((point) => point.newStudents + point.newTeachers)
  const started = sum((point) => point.attemptsStarted)
  const submitted = sum((point) => point.attemptsSubmitted)
  const statusSlices = Object.entries(stats.examCountByStatus)
    .filter(([, count]) => (count ?? 0) > 0)
    .map(([status, count]) => ({ status, name: STATUS_LABELS[status] ?? status, value: count ?? 0, color: STATUS_COLORS[status] ?? 'var(--muted)' }))
  const examTotal = statusSlices.reduce((total, slice) => total + slice.value, 0)
  const alerts = stats.alertsByType.map((row) => ({ ...row, label: formatAlertType(row.type) }))

  const kpis = [
    { label: 'New accounts', value: newAccounts.toLocaleString() },
    { label: 'Total accounts', value: (series.at(-1)?.totalAccounts ?? 0).toLocaleString() },
    { label: 'New organizations', value: sum((point) => point.newOrganizations).toLocaleString() },
    { label: 'Exams created', value: sum((point) => point.examsCreated).toLocaleString() },
    { label: 'Attempts completed', value: `${submitted.toLocaleString()} / ${started.toLocaleString()}` },
    { label: 'Average published score', value: formatPercent(stats.averagePublishedPercent) },
  ]

  return (
    <>
      <section aria-label="Totals for the range" className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--line)] md:grid-cols-3 xl:grid-cols-6">
        {kpis.map((kpi) => (
          <article key={kpi.label} className="bg-[var(--surface)] px-5 py-4">
            <p className="text-[13px] leading-[18px] text-[var(--muted)]">{kpi.label}</p>
            <p className="mt-1 font-mono text-[22px] leading-8 font-medium text-[var(--graphite)] tnum">{kpi.value}</p>
          </article>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="New accounts">
          <figure className="analytics-chart" aria-label={`New students and teachers ${BUCKET_WORD[stats.bucket]}`}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: 'var(--line)' }} tickLine={false} minTickGap={12} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={(row: (typeof series)[number]) => [row.label, `New students ${row.newStudents}`, `New teachers ${row.newTeachers}`, `Total accounts ${row.totalAccounts}`]} />} />
                <Legend wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }} />
                <Bar dataKey="newStudents" name="New students" stackId="new" fill="var(--chart-1)" maxBarSize={24} isAnimationActive={false} />
                <Bar dataKey="newTeachers" name="New teachers" stackId="new" fill="var(--chart-2)" radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </figure>
        </Panel>

        <Panel title="Organization growth">
          <figure className="analytics-chart" aria-label="Organizations on the platform at the end of each period">
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={series} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: 'var(--line)' }} tickLine={false} minTickGap={12} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ stroke: 'var(--line-strong)' }} content={<ChartTooltip format={(row: (typeof series)[number]) => [row.label, `Organizations ${row.totalOrganizations}`, `New ${row.newOrganizations}`]} />} />
                <Line type="monotone" dataKey="totalOrganizations" name="Organizations" stroke="var(--chart-1)" strokeWidth={2} dot={series.length <= 12} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </figure>
        </Panel>

        <Panel title="Exam volume">
          <figure className="analytics-chart" aria-label={`Exams created ${BUCKET_WORD[stats.bucket]}`}>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: 'var(--line)' }} tickLine={false} minTickGap={12} />
                <YAxis allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={(row: (typeof series)[number]) => [row.label, `${row.examsCreated} exam${row.examsCreated === 1 ? '' : 's'} created`]} />} />
                <Bar dataKey="examsCreated" name="Exams created" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </figure>
        </Panel>

        <Panel title="Attempt completion">
          <figure className="analytics-chart" aria-label="Share of started attempts that were submitted">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: 'var(--line)' }} tickLine={false} minTickGap={12} />
                <YAxis domain={[0, 100]} unit="%" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={(row: (typeof series)[number]) => [row.label, `Completion ${formatPercent(row.completionRate)}`, `${row.attemptsSubmitted} of ${row.attemptsStarted} started attempts submitted`]} />} />
                <Bar dataKey="completionRate" name="Completion rate" fill="var(--chart-1)" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
            <figcaption className="analytics-chart__caption">Attempts started in each period that were submitted</figcaption>
          </figure>
        </Panel>

        <Panel title="Alert types">
          {alerts.length === 0 ? (
            <p className="analytics-empty">No integrity alert in this range.</p>
          ) : (
            <figure className="analytics-chart" aria-label="Integrity alerts by type">
              <ResponsiveContainer width="100%" height={Math.max(160, alerts.length * 34 + 24)}>
                <BarChart data={alerts} layout="vertical" margin={{ top: 0, right: 24, bottom: 0, left: 24 }}>
                  <CartesianGrid stroke="var(--line)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="label" width={110} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} content={<ChartTooltip format={(row: (typeof alerts)[number]) => [row.label, `${row.count} alert${row.count === 1 ? '' : 's'}`]} />} />
                  <Bar dataKey="count" name="Alerts" fill="var(--chart-3)" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </figure>
          )}
        </Panel>

        <Panel title="Exams by status">
          {examTotal === 0 ? (
            <p className="analytics-empty">No exam was created in this range.</p>
          ) : (
            <figure className="analytics-donut" aria-label={`Status of the ${examTotal} exams created in the range`}>
              <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
                <div className="analytics-donut__chart">
                  <ResponsiveContainer width="100%" height={200}>
                    <PieChart>
                      <Pie data={statusSlices} dataKey="value" nameKey="name" innerRadius={58} outerRadius={88} paddingAngle={statusSlices.length > 1 ? 2 : 0} stroke="var(--surface)" isAnimationActive={false}>
                        {statusSlices.map((slice) => <Cell key={slice.status} fill={slice.color} />)}
                      </Pie>
                      <Tooltip content={<ChartTooltip format={(row: (typeof statusSlices)[number]) => [row.name, `${row.value} exam${row.value === 1 ? '' : 's'}`]} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <p className="analytics-donut__center" aria-hidden="true"><strong>{examTotal}</strong><span>exams</span></p>
                </div>
                <ul className="analytics-donut__legend">
                  {statusSlices.map((slice) => (
                    <li key={slice.status}>
                      <span className="analytics-donut__swatch" style={{ background: slice.color }} aria-hidden="true" />
                      <span className="analytics-donut__name">{slice.name}</span>
                      <span className="analytics-donut__value">{slice.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </figure>
          )}
        </Panel>
      </div>

      <details className="analytics-chart__table mt-6">
        <summary>Show the data as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Period</th><th scope="col">New students</th><th scope="col">New teachers</th><th scope="col">Total accounts</th>
              <th scope="col">Organizations</th><th scope="col">Exams created</th><th scope="col">Attempts started</th><th scope="col">Submitted</th><th scope="col">Completion</th>
            </tr>
          </thead>
          <tbody>
            {series.map((point) => (
              <tr key={point.period}>
                <td>{point.label}</td><td>{point.newStudents}</td><td>{point.newTeachers}</td><td>{point.totalAccounts}</td>
                <td>{point.totalOrganizations}</td><td>{point.examsCreated}</td><td>{point.attemptsStarted}</td><td>{point.attemptsSubmitted}</td><td>{formatPercent(point.completionRate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
