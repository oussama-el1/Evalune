import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  Cell,
} from 'recharts'
import { Link } from 'react-router'
import { Chip, Icon, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { LiveStatus } from '@/features/analytics/components/LiveStatus'
import { useAnalyticsLive } from '@/features/analytics/useAnalyticsLive'
import '@/features/analytics/styles/analytics.css'
import {
  getAdminAuditEvents,
  getAdminDashboardStats,
  getAdminOrganizations,
  getAdminUsersPage,
  type AdminAuditEvent,
  type AdminUser,
  type AdminDashboardStats,
  type AdminOrganization,
  type DashboardAlertPoint,
  type DashboardTimeRange,
} from './api'
import { NewestAccounts } from './NewestAccounts'

const TIME_RANGES: readonly DashboardTimeRange[] = [
  '7 days',
  '30 days',
  '6 months',
]

interface KpiCardProps {
  label: string
  value: string | number
  delta?: string
  tone?: 'up' | 'down' | 'warn'
  icon?: IconName
  className?: string
}

function KpiCard({ label, value, delta, tone = 'up', icon, className = '' }: KpiCardProps) {
  const deltaToneClass =
    tone === 'down'
      ? 'text-[var(--oxide)]'
      : tone === 'warn'
        ? 'text-[var(--signal-ink)]'
        : 'text-[var(--leaf)]'

  return (
    <article className={`bg-[var(--surface)] px-5 py-4 ${className}`}>
      <p className="flex items-center gap-1.5 text-[13px] leading-[18px] text-[var(--muted)]">
        {icon && <Icon name={icon} size={14} />}
        <span>{label}</span>
      </p>
      <p className="mt-1 font-mono text-[22px] sm:text-[26px] leading-8 font-medium text-[var(--graphite)] tnum">
        {value}
      </p>
      {delta && (
        <p className={`mt-0.5 text-[13px] leading-[18px] ${deltaToneClass}`}>
          {delta}
        </p>
      )}
    </article>
  )
}

interface DashboardPanelProps {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  pad?: boolean
  children: React.ReactNode
}

function DashboardPanel({
  title,
  subtitle,
  actions,
  pad = true,
  children,
}: DashboardPanelProps) {
  return (
    <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
      <div className="flex h-14 items-center justify-between gap-3 border-b border-[var(--line)] px-5">
        <div className="min-w-0">
          <h2 className="text-[17px] leading-[25px] font-semibold text-[var(--graphite)] truncate">
            {title}
          </h2>
          {subtitle && (
            <p className="-mt-0.5 text-[13px] leading-[18px] text-[var(--muted)] truncate">
              {subtitle}
            </p>
          )}
        </div>
        {actions}
      </div>
      <div className={pad ? 'p-5' : undefined}>{children}</div>
    </section>
  )
}

// ─── LineSeries: describes one line in the chart ──────────────────────────────
// Same shape as before so the call-site doesn't change.
interface LineSeries {
  name: string        // legend label ("Students" / "Teachers")
  values: number[]    // one number per label
  color: string       // CSS color (we pass our design-system vars)
  dashed?: boolean    // Teachers line is dashed
}

// ─── GrowthLineChart (Recharts version) ───────────────────────────────────────
// WHY Recharts?
//  • ResponsiveContainer replaces the manual ResizeObserver + useRef + useState
//  • Coordinate math (scaling, flipping Y) is handled internally
//  • We get hover tooltips, animated transitions, and a Y-axis for free
function GrowthLineChart({labels, series, label, height = 200, loading = false,}: {
  labels: string[] // periods (e.g. "W1", "W2", "W3") or monthly (e.g. "Jan", "Feb", "Mar") ...
  series: LineSeries[]
  label: string // (e.g. "Platform growth")
  height?: number
  loading?: boolean
}) {

  // ── Loading skeleton (unchanged) ──────────────────────────────────────────
  // WHY keep this? Recharts doesn't render anything useful with empty data,
  // so we show the same animated placeholder the user already sees.
  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label={`Loading ${label.toLowerCase()}`}
        className="w-full animate-pulse rounded-md bg-[var(--surface-2)]"
        style={{ height }}
      />
    )
  }

  // ── Empty state (unchanged) ───────────────────────────────────────────────
  if (labels.length === 0) {
    return (
      <p className="py-12 text-center text-[14px] text-[var(--muted)]">
        No growth data available for this period.
      </p>
    )
  }

  //  Transform data ────────────────────────────────────────────────
  // WHY? Recharts expects ONE array of objects (rows), not separate arrays.
  // Before:  labels=["W1","W2"],  students=[1200,1450],  teachers=[85,96]
  // After:   [{ period:"W1", Students:1200, Teachers:85 }, ...]
  const data = labels.map((period, i) => {
    const point: Record<string, string | number> = { period } // eg period : eg "W1"
    for (const s of series) {
      point[s.name] = s.values[i] ?? 0
    }
    return point
  })

  return (

    <figure>
      {/* ResponsiveContainer: fills parent width, fixed height.*/}
      <ResponsiveContainer width="100%" height={height}>

        {/* LineChart: the main container. It receives the data array and
            internally computes X/Y scales (replaces getX + max + Y-flip math). */}
        <LineChart data={data} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>

          {/* CartesianGrid: light horizontal dashed lines.
              REPLACES: the 4 manually-positioned <line> elements. */}
          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />

          {/* XAxis: reads the "period" key from each data object and renders
              labels at the bottom. REPLACES: the <text> elements loop. */}
          <XAxis
            dataKey="period"
            tick={{ fontSize: 12, fill: 'var(--muted)' }}
            axisLine={{ stroke: 'var(--line)' }}
            tickLine={false}
          />

          {/* YAxis: auto-calculates nice tick values (0, 500, 1000...) and
              draws them on the left. We didn't have this before — free upgrade. */}
          <YAxis
            tick={{ fontSize: 12, fill: 'var(--muted)' }}
            axisLine={false}
            tickLine={false}
          />

          {/* Tooltip: hover any point to see its exact value in a floating box.
              REPLACES: the <title> inside each <rect> (which only showed on
              long-hover and wasn't mobile-friendly). */}
          <Tooltip
            contentStyle={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 8,
              fontSize: 13,
            }}
          />

          {/* Legend: shows colored markers + series names below the chart.
              REPLACES: the manual <span> loop we had in the <figcaption>. */}
          <Legend
            iconType="plainline"
            wrapperStyle={{ fontSize: 13, color: 'var(--muted)' }}
          />

          {/* One <Line> per series. Each reads its dataKey from the data objects.
              // REPLACES: <polyline> + <rect> per series (~30 lines of SVG math). */}
          {series.map((s) => (
            <Line
              key={s.name}
              type="monotone"            // smooth curve (not jagged)
              dataKey={s.name}           // which field to plot ("Students" / "Teachers")
              stroke={s.color}           // line color from our design system
              strokeWidth={2}
              strokeDasharray={s.dashed ? '5 4' : undefined}  // dashed for Teachers
              dot={{ r: 3, fill: s.color }}                    // small dots at each point
              activeDot={{ r: 5 }}                             // bigger dot on hover
            />
          ))}
        </LineChart>
      </ResponsiveContainer>

      {/* Screen-reader caption (unchanged) */}
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  )
}

function AlertsBarChart({
  data,
  label,
  height = 160,
  unit = '',
  loading = false,
}: {
  data: DashboardAlertPoint[]
  label: string
  height?: number
  unit?: string
  loading?: boolean
}) {
  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label={`Loading ${label.toLowerCase()}`}
        className="w-full animate-pulse rounded-md bg-[var(--surface-2)]"
        style={{ height }}
      />
    )
  }

  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-[14px] text-[var(--muted)]">
        No integrity alerts recorded for this period.
      </p>
    )
  }
  return (
    <figure>
      <ResponsiveContainer width="100%" height={height + 22}>
        <BarChart
          data={data}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke="var(--line)" />

          <XAxis
            dataKey="k"
            axisLine={false}
            tickLine={false}
            interval={0}
            tick={{
              fill: 'var(--muted)',
              fontSize: 10,
              fontFamily: 'IBM Plex Mono, monospace',
            }}
          />

          <YAxis hide allowDecimals={false} />

          <Tooltip
            cursor={false}
            formatter={(value) => [`${value ?? 0}${unit}`, 'Alerts']}
            contentStyle={{
              backgroundColor: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 8,
              fontSize: 13,
            }}
          />

          <Bar dataKey="v" maxBarSize={70} radius={[4, 4, 4, 4]}>
            {data.map((point) => (
              <Cell
                key={point.k}
                fill="var(--chart-3)"
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <figcaption className="sr-only">{label}</figcaption>

      <details className="mt-2 text-[13px] leading-[18px] text-[var(--muted)]">
        <summary className="cursor-pointer hover:text-[var(--graphite)]">
          View as table
        </summary>

        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{label}</caption>
          <tbody>
            {data.map((point) => (
              <tr key={point.k} className="border-t border-[var(--line)]">
                <th scope="row" className="py-1 font-normal">
                  {point.k}
                </th>
                <td className="py-1 text-right font-mono tnum">
                  {point.v}
                  {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

function formatUtcTimestamp(date: Date): string {
  const weekday = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(date)
  const dayMonthYear = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
  }).format(date)

  return `${weekday} ${dayMonthYear} · ${time} UTC`
}

export function AdminDashboard() {
  const [range, setRange] = useState<DashboardTimeRange>('30 days')
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [recentAudit, setRecentAudit] = useState<AdminAuditEvent[]>([])
  const [attentionOrgs, setAttentionOrgs] = useState<AdminOrganization[]>([])
  const [newestUsers, setNewestUsers] = useState<AdminUser[]>([])
  const [isStatsLoading, setIsStatsLoading] = useState<boolean>(true)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [listsError, setListsError] = useState<string | null>(null)
  const [currentDate, setCurrentDate] = useState(new Date())
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [reload, setReload] = useState(0)
  /** The next load is a live refresh: keep the numbers on screen, no loading state, no error banner. */
  const silentStats = useRef(false)
  const silentLists = useRef(false)

  // Live: attempts submitted, grades and integrity alerts arrive on the stream; sign-ups and attempts started
  // have no event, so the page also refreshes every 5 seconds.
  const onLiveChange = useCallback(() => {
    silentStats.current = true
    silentLists.current = true
    setReload((count) => count + 1)
  }, [])
  const live = useAnalyticsLive(onLiveChange, { alwaysPoll: true, pollMs: 5_000 })

  const errorMessage = [statsError, listsError].filter(Boolean).join(' · ')


  useEffect(() => {
  const interval = setInterval(() => {
    setCurrentDate(new Date())
  }, 1000);

  return () => clearInterval(interval);
}, [])


  useEffect(() => {
    let cancelled = false

    const refresh = silentLists.current
    silentLists.current = false

    async function loadLists() {
      try {
        if (!refresh) setListsError(null)
        const [auditEvents, organizations, newest] = await Promise.all([
          getAdminAuditEvents({ page: 1, pageSize: 4 }),
          getAdminOrganizations({page : 1 , pageSize : 4 , status : 'suspended' }),
          getAdminUsersPage({ page: 1, pageSize: 5, sortBy: 'createdAt', sortDir: 'desc' }),
        ])
        if (cancelled) return
        setRecentAudit(auditEvents)
        setAttentionOrgs(organizations)
        setNewestUsers(newest.items)
        setListsError(null)
      } catch {
        if (!cancelled && !refresh) {
          setListsError('Unable to load recent admin lists.')
        }
      }
    }

    loadLists()

    return () => {
      cancelled = true
    }
  }, [reload])

  useEffect(() => {
    let cancelled = false

    const refresh = silentStats.current
    silentStats.current = false

    async function loadStats() {
      try {
        if (!refresh) {
          setIsStatsLoading(true)
          setStatsError(null)
        }
        const dashboardStats = await getAdminDashboardStats(range)
        if (!cancelled) {
          setStats(dashboardStats)
          setStatsError(null)
          setUpdatedAt(new Date())
        }
      } catch {
        if (!cancelled && !refresh) {
          setStatsError('Unable to load dashboard metrics.')
        }
      } finally {
        if (!cancelled) {
          setIsStatsLoading(false)
        }
      }
    }

    loadStats()

    return () => {
      cancelled = true
    }
  }, [range, reload])

  return (
    <div className="w-full min-w-0">
      {/* ── Page Header & Time Range Toggle ─────────────────────────────── */}
      <header className="mb-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="mb-1 text-[13px] leading-[18px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">
              Platform administration
            </p>
            <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
              Overview
            </h1>
            <p className="mt-1.5 max-w-2xl text-[15px] leading-[23px] text-[var(--muted)]">
              {formatUtcTimestamp(currentDate)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
          <LiveStatus state={live} updatedAt={updatedAt} />
          <div
            role="radiogroup"
            aria-label="Time range"
            className="inline-flex rounded-lg border border-[var(--line-strong)] bg-[var(--canvas)] p-0.5"
          >
            {TIME_RANGES.map((option) => {
              const selected = option === range
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setRange(option)}
                  className={`h-8 cursor-pointer rounded-md px-3 text-[13px] leading-[18px] font-medium transition-colors duration-150 ${
                    selected
                      ? 'bg-[var(--surface)] text-[var(--graphite)] shadow-[0_0_0_1px_var(--line)]'
                      : 'text-[var(--muted)] hover:text-[var(--graphite)]'
                  }`}
                >
                  {option}
                </button>
              )
            })}
          </div>
          </div>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <Icon name="alert" className="text-[var(--oxide)]" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* ── 10-Metric KPI Grid (2x5 / 5x2 hairline dividers) ─────────────── */}
      <section
        aria-label="Platform metrics"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--line)] lg:grid-cols-5"
      >
        <KpiCard
          label="Total users"
          value={stats?.totalUsers ?? '—'}
          delta={stats?.totalUsersDelta}
          icon="users"
        />
        <KpiCard
          label="Active users"
          value={stats?.activeUsers ?? '—'}
          delta={stats?.activeUsersDelta}
          icon="user"
        />
        <KpiCard
          label="Teachers / Students"
          value={
            stats ? `${stats.teachersCount} / ${stats.studentsCount}` : '—'
          }
          icon="exams"
        />
        <KpiCard
          label="Organizations"
          value={stats?.organizationsCount ?? '—'}
          delta={stats?.organizationsDelta}
          icon="org"
        />
        <KpiCard
          label="Published + open exams"
          value={stats?.openExamsCount ?? '—'}
          icon="calendar"
        />
        <KpiCard
          label="Attempts today"
          value={stats?.attemptsToday ?? '—'}
          delta={stats?.attemptsLiveLabel}
          icon="live"
        />
        <KpiCard
          label="Integrity alerts today"
          value={stats?.alertsToday ?? '—'}
          delta={stats?.alertsEscalatedLabel}
          tone="warn"
          icon="shield"
        />
        <KpiCard
          label="Completion rate"
          value={stats?.completionRate ?? '—'}
          icon="check"
        />
        <KpiCard
          label="Suspended accounts"
          value={stats?.suspendedAccounts ?? '—'}
          tone="down"
          delta={stats?.suspendedDelta}
          icon="lock"
          // 9 cards in a 5-column grid: the last one is two wide, so the grid has no gap.
          className="col-span-2 lg:col-span-2"
        />
      </section>

      {/* ── Charts Row ──────────────────────────────────────────────────── */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <DashboardPanel
          title="Platform growth"
          subtitle={stats?.growth.subtitle ?? 'Monthly active accounts'}
        >
          <GrowthLineChart
            labels={stats?.growth.labels ?? []} //  periods (e.g. "W1", "W2", "W3") or monthly (e.g. "Jan", "Feb", "Mar") ...
            label="Platform growth"
            loading={isStatsLoading && stats === null}
            series={[
              {
                name: 'Students',
                values: stats?.growth.students ?? [],
                color: 'var(--chart-1)',
              },
              {
                name: 'Teachers',
                values: stats?.growth.teachers ?? [],
                color: 'var(--chart-2)',
                dashed: true,
              },
            ]}
          />
        </DashboardPanel>

        <DashboardPanel title="Alerts by type" subtitle={`Last ${range}`}>
          <AlertsBarChart
            label="Alerts by type"
            loading={isStatsLoading && stats === null}
            data={stats?.alertsByType ?? []}
          />
        </DashboardPanel>
      </div>

      {/* ── Newest Accounts, Recent Activity & Organizations Needing Attention ── */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
        <DashboardPanel
          title="Newest accounts"
          pad={false}
          actions={
            <LinkButton size="sm" variant="tertiary" to="/admin/users">
              View all
            </LinkButton>
          }
        >
          <NewestAccounts users={newestUsers} />
        </DashboardPanel>

        <DashboardPanel
          title="Recent activity"
          pad={false}
          actions={
            <LinkButton size="sm" variant="tertiary" to="/admin/audit">
              View audit
            </LinkButton>
          }
        >
          {recentAudit.length === 0 ? (
            <p className="px-5 py-6 text-[14px] text-[var(--muted)]">
              No recent admin events.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {recentAudit.map((event) => (
                <li
                  key={event.id}
                  className="grid grid-cols-1 gap-1 px-5 py-3 text-[14px] sm:grid-cols-[150px_1fr_auto] sm:items-center sm:gap-4"
                >
                  <span className="font-mono text-[13px] leading-[18px] text-[var(--muted)] tnum">
                    {event.timestamp}
                  </span>
                  <span className="min-w-0">
                    <span className="font-medium text-[var(--evergreen)]">
                      {event.actor}
                    </span>{' '}
                    <span className="text-[var(--muted)]">
                      {event.action.toLowerCase()}
                    </span>{' '}
                    <span className="font-medium text-[var(--evergreen)]">
                      {event.target}
                    </span>
                    <span className="block text-[13px] leading-[18px] text-[var(--muted)]">
                      {event.detail}
                    </span>
                  </span>
                  <span title={event.id} className="cursor-help font-mono text-[13px] leading-[18px] text-[var(--muted)]">
                    {`AUD-${event.id.slice(-6).toUpperCase()}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </DashboardPanel>

        <DashboardPanel title="Organizations needing attention" pad={false}>
          {attentionOrgs.length === 0 ? (
            <p className="px-5 py-6 text-[14px] text-[var(--muted)]">
              All organizations are active.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {attentionOrgs.map((org) => (
                <li key={org.id}>
                  <Link
                    to={`/admin/organizations/${org.id}`}
                    className="flex h-14 items-center gap-3 px-5 transition-colors hover:bg-[var(--surface-2)]"
                  >
                    <Icon name="org" className="text-[var(--muted)]" />
                    <span className="flex-1 truncate text-[14px] font-medium text-[var(--graphite)]">
                      {org.name}
                    </span>
                    <Chip
                      tone={org.status === 'Suspended' ? 'error' : 'warning'}
                      icon={org.status === 'Suspended' ? 'lock' : 'clock'}
                    >
                      {org.status}
                    </Chip>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </DashboardPanel>
      </div>
    </div>
  )
}
