import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Chip, Icon, type IconName } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import {
  getAdminAuditEvents,
  getAdminDashboardStats,
  getAdminOrganizations,
  type AdminAuditEvent,
  type AdminDashboardStats,
  type AdminOrganization,
  type DashboardAlertPoint,
  type DashboardTimeRange,
} from './api'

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
}

function KpiCard({ label, value, delta, tone = 'up', icon }: KpiCardProps) {
  const deltaToneClass =
    tone === 'down'
      ? 'text-[var(--oxide)]'
      : tone === 'warn'
        ? 'text-[var(--signal-ink)]'
        : 'text-[var(--leaf)]'

  return (
    <article className="bg-[var(--surface)] px-5 py-4">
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

interface LineSeries {
  name: string
  values: number[]
  color: string
  dashed?: boolean
}

function GrowthLineChart({
  labels,
  series,
  label,
  height = 180,
  loading = false,
}: {
  labels: string[]
  series: LineSeries[]
  label: string
  height?: number
  loading?: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return

    const update = () => {
      const nextWidth = Math.round(el.getBoundingClientRect().width)
      if (nextWidth > 0) setWidth(nextWidth)
    }

    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  if (loading) {
    return (
      <div
        aria-busy="true"
        aria-label={`Loading ${label.toLowerCase()}`}
        className="w-full animate-pulse rounded-md bg-[var(--surface-2)]"
        style={{ height: height + 20 }}
      />
    )
  }

  if (labels.length === 0) {
    return (
      <p className="py-12 text-center text-[14px] text-[var(--muted)]">
        No growth data available for this period.
      </p>
    )
  }

  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.1
  const getX = (index: number) =>
    labels.length > 1 ? (index * width) / (labels.length - 1) : width / 2

  return (
    <figure>
      <div ref={containerRef} className="w-full">
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${width} ${height + 20}`}
          className="w-full overflow-visible"
          style={{ height: height + 20 }}
        >
          {[0.25, 0.5, 0.75, 1].map((fraction) => (
            <line
              key={fraction}
              x1="0"
              x2={width}
              y1={height - height * fraction}
              y2={height - height * fraction}
              stroke="var(--line)"
            />
          ))}
          {series.map((s) => (
            <polyline
              key={s.name}
              fill="none"
              stroke={s.color}
              strokeWidth="2"
              strokeDasharray={s.dashed ? '5 4' : undefined}
              points={s.values
                .map((value, index) => `${getX(index)},${height - (value / max) * height}`)
                .join(' ')}
            />
          ))}
          {series.map((s) =>
            s.values.map((value, index) => (
              <rect
                key={`${s.name}-${labels[index] ?? index}`}
                x={getX(index) - 2.5}
                y={height - (value / max) * height - 2.5}
                width="5"
                height="5"
                fill={s.color}
              >
                <title>{`${s.name} ${labels[index] ?? ''}: ${value.toLocaleString()}`}</title>
              </rect>
            )),
          )}
          {labels.map((period, index) => (
            <text
              key={`${period}-${index}`}
              x={getX(index)}
              y={height + 16}
              fontSize="10"
              textAnchor={
                labels.length === 1
                  ? 'middle'
                  : index === 0
                    ? 'start'
                    : index === labels.length - 1
                      ? 'end'
                      : 'middle'
              }
              fill="var(--muted)"
              fontFamily="var(--font-mono)"
            >
              {period}
            </text>
          ))}
        </svg>
      </div>
      <figcaption className="sr-only">{label}</figcaption>
      <div className="mt-2 flex flex-wrap gap-4 text-[13px] leading-[18px] text-[var(--muted)]">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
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

  const max = Math.max(1, ...data.map((d) => d.v))

  return (
    <figure>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${data.length * 40} ${height}`}
        className="w-full"
        preserveAspectRatio="none"
        style={{ height }}
      >
        {[0.25, 0.5, 0.75, 1].map((fraction) => (
          <line
            key={fraction}
            x1="0"
            x2={data.length * 40}
            y1={height - height * fraction}
            y2={height - height * fraction}
            stroke="var(--line)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {data.map((point, index) => {
          const barHeight = (point.v / max) * (height - 8)
          return (
            <g key={point.k}>
              <rect
                x={index * 40 + 8}
                y={height - barHeight}
                width="24"
                height={barHeight}
                rx="2"
                fill={point.tone || 'var(--evergreen)'}
                className="transition-all duration-500"
              >
                <title>{`${point.k}: ${point.v}${unit}`}</title>
              </rect>
            </g>
          )
        })}
      </svg>
      <div
        aria-hidden="true"
        className="mt-1.5 grid font-mono text-[10px] leading-none text-[var(--muted)] tnum"
        style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
      >
        {data.map((point) => (
          <span key={point.k} className="truncate text-center">
            {point.k}
          </span>
        ))}
      </div>
      <figcaption className="sr-only">{label}</figcaption>
      <details className="mt-2 text-[13px] leading-[18px] text-[var(--muted)]">
        <summary className="cursor-pointer hover:text-[var(--graphite)]">
          View as table
        </summary>
        <table className="mt-2 w-full text-left">
          <tbody>
            {data.map((point) => (
              <tr key={point.k} className="border-t border-[var(--line)]">
                <td className="py-1">{point.k}</td>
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
  const [isStatsLoading, setIsStatsLoading] = useState<boolean>(true)
  const [statsError, setStatsError] = useState<string | null>(null)
  const [listsError, setListsError] = useState<string | null>(null)
  const [currentDate, setCurrentDate] = useState(new Date())

  const errorMessage = [statsError, listsError].filter(Boolean).join(' · ')


  useEffect(() => {
  const interval = setInterval(() => {
    setCurrentDate(new Date())
  }, 1000);

  return () => clearInterval(interval);
}, [])

  useEffect(() => {
    let cancelled = false

    async function loadLists() {
      try {
        setListsError(null)
        const [auditEvents, organizations] = await Promise.all([
          getAdminAuditEvents(),
          getAdminOrganizations(),
        ])
        if (cancelled) return
        setRecentAudit(auditEvents.slice(0, 4))
        setAttentionOrgs(organizations.filter((org) => org.status !== 'Active'))
      } catch {
        if (!cancelled) {
          setListsError('Unable to load recent admin lists.')
        }
      }
    }

    loadLists()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadStats() {
      try {
        setIsStatsLoading(true)
        setStatsError(null)
        const dashboardStats = await getAdminDashboardStats(range)
        if (!cancelled) {
          setStats(dashboardStats)
        }
      } catch {
        if (!cancelled) {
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
  }, [range])

  return (
    <main className="w-full max-w-[1440px] px-4 py-6 lg:px-8 lg:py-7 font-[var(--font-sans)]">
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
          label="Avg. autosave latency"
          value={stats?.autosaveLatency ?? '—'}
          icon="clock"
        />
        <KpiCard
          label="Suspended accounts"
          value={stats?.suspendedAccounts ?? '—'}
          tone="down"
          delta={stats?.suspendedDelta}
          icon="lock"
        />
      </section>

      {/* ── Charts Row ──────────────────────────────────────────────────── */}
      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <DashboardPanel
          title="Platform growth"
          subtitle={stats?.growth.subtitle ?? 'Monthly active accounts'}
        >
          <GrowthLineChart
            label="Platform growth"
            loading={isStatsLoading && stats === null}
            labels={stats?.growth.labels ?? []}
            series={[
              {
                name: 'Students',
                values: stats?.growth.students ?? [],
                color: 'var(--evergreen)',
              },
              {
                name: 'Teachers',
                values: stats?.growth.teachers ?? [],
                color: 'var(--ocean)',
                dashed: true,
              },
            ]}
          />
        </DashboardPanel>

        <DashboardPanel title="Alerts by type" subtitle="Today">
          <AlertsBarChart
            label="Alerts by type"
            loading={isStatsLoading && stats === null}
            data={stats?.alertsByType ?? []}
          />
        </DashboardPanel>
      </div>

      {/* ── Recent Activity & Organizations Needing Attention ───────────── */}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <DashboardPanel
          title="Recent admin activity"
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
                    {`AUD-${event.id.length > 10 ? event.id.slice(0, 5) : event.id}…`}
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
    </main>
  )
}
