import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Avatar, Icon, type IconName } from '@evalune/ui'

import { NotFoundPage } from '../public/SystemPages'
import {
  deleteOrganization,
  getAdminOrganizationDetail,
  restoreOrganization,
  suspendOrganization,
  type AdminOrganizationDetailData,
} from './api'

/* ─── 1. Exam Status Chip (matching Figma tokens) ─────────────────────────── */

interface ExamStatusConfig {
  label: string
  classes: string
  icon: IconName
}

const EXAM_STATUS_CONFIG: Record<string, ExamStatusConfig> = {
  draft: {
    label: 'Draft',
    classes: 'text-[var(--ink-2)] bg-[var(--canvas)] border-[var(--line-strong)]',
    icon: 'edit',
  },
  published: {
    label: 'Published',
    classes: 'text-[var(--ocean)] bg-[var(--ocean-100)] border-[var(--ocean)]/25',
    icon: 'calendar',
  },
  open: {
    label: 'Open',
    classes: 'text-[var(--leaf)] bg-[var(--leaf-100)] border-[var(--leaf)]/25',
    icon: 'play',
  },
  in_review: {
    label: 'In review',
    classes: 'text-[var(--signal-ink)] bg-[var(--signal-100)] border-[var(--signal)]/40',
    icon: 'grading',
  },
  results_published: {
    label: 'Results published',
    classes: 'text-[var(--evergreen)] bg-[var(--evergreen-100)] border-[var(--evergreen)]/25',
    icon: 'check',
  },
  closed: {
    label: 'Closed',
    classes: 'text-[var(--ink-2)] bg-[var(--surface)] border-[var(--line-strong)]',
    icon: 'stop',
  },
}

export function ExamStatusChip({ status }: { status: string }) {
  const normalizedKey = status.toLowerCase().replace(/\s+/g, '_')
  const config = EXAM_STATUS_CONFIG[normalizedKey] || EXAM_STATUS_CONFIG.draft

  return (
    <span
      className={`inline-flex h-6 items-center gap-1 rounded-md border px-2 text-[12px] font-medium whitespace-nowrap ${config.classes}`}
    >
      <Icon name={config.icon} size={13} />
      <span>{config.label}</span>
    </span>
  )
}
interface BarChartProps {
  label: string
  data: Array<{ k: string; v: number }>
  height?: number
}

export function BarChart({ label, data, height = 120 }: BarChartProps) {
  const maxValue = Math.max(...data.map((d) => d.v), 1)
  const chartWidth = data.length * 40

  return (
    <figure>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${chartWidth} ${height}`}
        className="w-full"
        preserveAspectRatio="none"
        style={{ height }}
      >
        {/* Horizontal grid lines */}
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = height - height * ratio
          return (
            <line
              key={ratio}
              x1="0"
              x2={chartWidth}
              y1={y}
              y2={y}
              stroke="var(--line)"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          )
        })}

        {/* Dynamic bars */}
        {data.map((item, index) => {
          const barHeight = (item.v / maxValue) * (height - 8)
          const x = index * 40 + 8
          const y = height - barHeight

          return (
            <g key={item.k}>
              <rect
                x={x}
                y={y}
                width={24}
                height={barHeight}
                rx={2}
                fill="var(--evergreen)"
                className="transition-all duration-300 hover:opacity-85"
              >
                <title>{`${item.k}: ${item.v}`}</title>
              </rect>
            </g>
          )
        })}
      </svg>

      {/* Week labels */}
      <div
        aria-hidden="true"
        className="mt-1.5 grid font-mono text-[10px] text-[var(--muted)] tnum"
        style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}
      >
        {data.map((item) => (
          <span key={item.k} className="truncate text-center">
            {item.k}
          </span>
        ))}
      </div>

      <figcaption className="sr-only">{label}</figcaption>

      {/* Accessible Table View */}
      <details className="mt-2 text-[13px] text-[var(--muted)]">
        <summary className="cursor-pointer hover:text-[var(--graphite)]">
          View as table
        </summary>
        <table className="mt-2 w-full text-left">
          <tbody>
            {data.map((item) => (
              <tr key={item.k} className="border-t border-[var(--line)]">
                <td className="py-1 text-[13px]">{item.k}</td>
                <td className="py-1 text-right font-mono text-[13px] tnum">{item.v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

/* ─── 3. Main Organization Detail Component ──────────────────────────────── */

export function AdminOrganizationDetail() {
  const { orgId } = useParams<{ orgId: string }>()
  const navigate = useNavigate()

  const [org, setOrg] = useState<AdminOrganizationDetailData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Modals state
  const [modalType, setModalType] = useState<null | 'suspend' | 'delete' | 'reactivate'>(null)
  const [suspendComment, setSuspendComment] = useState('')
  const [deleteInput, setDeleteInput] = useState('')
  const [toast, setToast] = useState<{ tone: 'success' | 'warning' | 'info' | 'error'; title: string; body?: string } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)




  // Auto dismiss toast after 4s
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  // Fetch organization data
  useEffect(() => {
    if (!orgId) return

    let cancelled = false
    async function fetchOrgan() {
      setIsLoading(true)
      setError(null)

      try {
        const data = await getAdminOrganizationDetail(orgId as string)
        if (cancelled) return

        if (!data) {
          setError('Organization not found.')
        } else {
          setOrg(data)
        }
      } catch (e) {
        if (!cancelled) {
          setError('Failed to load organization.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    fetchOrgan()
    return () => {
      cancelled = true
    }
  }, [orgId])

  if (isLoading) {
    return (
      <div className="w-full max-w-[1440px] px-4 py-6 font-[var(--font-sans)] lg:px-8 lg:py-7">
        <div className="p-8 text-[14px] text-[var(--muted)]">Loading organization...</div>
      </div>
    )
  }

  if (error || !org) {
    return <NotFoundPage />
  }

  const isSuspended = org.status.toLowerCase() === 'suspended'
  const formattedDate = org.createdAt
    ? new Date(org.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
    : '—'

  // Handle Suspend Confirm
  async function handleConfirmSuspend() {
    if (!org || suspendComment.trim().length <= 3) return

    try
    {
          setActionError(null)
          const updated = await suspendOrganization(org.id, suspendComment.trim())
          if (!updated)
          {
            setActionError(null)
            setSuspendComment('')
            setModalType(null)
            setToast({tone : 'error' , title : 'Something went wrong' , body : org.name})
            return
          }
          setOrg((prev) => prev ? { ...prev , status : updated.status , suspendReason : updated.suspendReason , suspendedAt : updated.suspendedAt} : null)
          setModalType(null)
          setSuspendComment('')
          setToast({
            tone: 'success',
            title: 'Organization suspended',
            body: org?.name,
          })

    }
    catch (err)
    {
      setModalType(null)
      setActionError(err instanceof Error ? err.message : 'Unable to suspend organization.')
    }

  }

  // Handle Reactivate Direct Action
  async function handleReactivate() {
      if (!org) return
      try {
        setActionError(null)
        const updated = await restoreOrganization(org.id)
        setOrg((prev) =>
          prev
            ? {
                ...prev,
                status: updated.status,
                suspendedAt: null,
                suspendReason: null,
              }
            : null,
        )
        setToast({
          tone: 'success',
          title: 'Organization reactivated',
          body: org.name,
        })
        setModalType(null)
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to reactivate organization.')
      }
}

  // Handle Delete Confirm
 async function handleConfirmDelete() {
    if (!org || deleteInput !== org.name) return
    try {
      setActionError(null)
      await deleteOrganization(org.id)
      setModalType(null)
      setDeleteInput('')
      navigate('/admin/organizations', {
        replace: true,
        state: {
          toast: {
            tone: 'success',
            title: 'Organization scheduled for deletion',
            body: `${org.name} was scheduled for deletion.`,
          },
        },
      })
    } catch (err) {
      setModalType(null)
      setDeleteInput('')
      setActionError(err instanceof Error ? err.message : 'Unable to delete organization.')
    }
}

  return (
    <div className="w-full max-w-[1440px] px-4 py-6 font-[var(--font-sans)] lg:px-8 lg:py-7">
      {/* ── Toast Notification Announcement (Figma design specs) ────── */}
      <div
        aria-live="polite"
        className="fixed bottom-6 right-6 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
      >
        {toast && (
          <div
            role="status"
            className="anim-toast flex items-start gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 shadow-[0_12px_32px_-12px_rgba(23,27,26,0.3)]"
          >
            <div className="mt-0.5 shrink-0">
              {toast.tone === 'success' && (
                <span className="text-[var(--leaf)]">
                  <Icon name="check" size={18} />
                </span>
              )}
              {toast.tone === 'warning' && (
                <span className="text-[var(--signal-ink)]">
                  <Icon name="alert" size={18} />
                </span>
              )}
              {toast.tone === 'info' && (
                <span className="text-[var(--ocean)]">
                  <Icon name="info" size={18} />
                </span>
              )}
              {toast.tone === 'error' && (
                <span className="text-[var(--oxide)]">
                  <Icon name="alert" size={18} />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-semibold text-[var(--graphite)]">
                {toast.title}
              </p>
              {toast.body && (
                <p className="mt-0.5 text-[13px] leading-[18px] text-[var(--muted)]">
                  {toast.body}
                </p>
              )}
            </div>

            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToast(null)}
              className="-mr-1 -mt-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--muted)] transition-colors hover:bg-[var(--canvas)] hover:text-[var(--graphite)]"
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        )}
      </div>

      {/* 1. Header & Breadcrumbs */}
      <header className="mb-6">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-[13px] text-[var(--muted)]">
          <Link
            to="/admin/organizations"
            className="underline-offset-2 hover:text-[var(--graphite)] hover:underline"
          >
            Organizations
          </Link>
          <Icon name="chevronR" size={12} className="shrink-0 text-[var(--muted)]" />
          <span className="text-[var(--ink-2)]">{org.name}</span>
        </nav>

        {/* Title & Action Buttons */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.015em] text-[var(--graphite)] md:text-[30px] md:leading-[38px]">
              {org.name}
            </h1>
            <p className="mt-1.5 text-[15px] leading-[23px] text-[var(--muted)]">
              Owner {org.owner} · created {formattedDate}
            </p>
          </div>

          {/* Action Buttons: Suspend/Reactivate & Delete */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalType(isSuspended ? 'reactivate' : 'suspend')}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--graphite)] transition-colors hover:bg-[var(--surface-2)]"
            >
              {isSuspended ? 'Reactivate' : 'Suspend'}
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteInput('')
                setModalType('delete')
              }}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[var(--oxide)] bg-[var(--oxide)] px-4 text-[14px] font-medium text-white transition-opacity hover:opacity-95"
            >
              <Icon name="trash" size={16} />
              <span>Delete</span>
            </button>
          </div>
        </div>
      </header>
      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
        >
          <Icon name="alert" className="text-[var(--oxide)]" />
          <span>{actionError}</span>
        </div>
      )}
        {error && (
      <div
        role="alert"
        className="mb-6 flex items-center gap-3 rounded-lg border border-[var(--oxide)]/30 bg-[var(--oxide-100)]/60 px-4 py-3 text-[14px] text-[var(--graphite)]"
      >
        <Icon name="alert" className="text-[var(--oxide)]" />
        <span>{error}</span>
      </div>
    )}

      {/* 2. 4-Card KPI Row */}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[var(--line)] bg-[var(--line)] lg:grid-cols-4">
        {/* Card 1: Members */}
        <div className="bg-[var(--surface)] px-5 py-4">
          <p className="text-[13px] text-[var(--muted)]">Members</p>
          <p className="mt-1 font-mono text-[26px] font-medium leading-8 text-[var(--graphite)] tnum">
            {org.membersCount}
          </p>
        </div>

        {/* Card 2: Exams */}
        <div className="bg-[var(--surface)] px-5 py-4">
          <p className="text-[13px] text-[var(--muted)]">Exams</p>
          <p className="mt-1 font-mono text-[26px] font-medium leading-8 text-[var(--graphite)] tnum">
            {org.examsCount}
          </p>
        </div>

        {/* Card 3: Attempts (30 days) */}
        <div className="bg-[var(--surface)] px-5 py-4">
          <p className="text-[13px] text-[var(--muted)]">Attempts (30 days)</p>
          <p className="mt-1 font-mono text-[26px] font-medium leading-8 text-[var(--graphite)] tnum">
            {org.attempts30d.toLocaleString()}
          </p>
        </div>

        {/* Card 4: Alerts (30 days) */}
        <div className="bg-[var(--surface)] px-5 py-4">
          <p className="text-[13px] text-[var(--muted)]">Alerts (30 days)</p>
          <p className="mt-1 font-mono text-[26px] font-medium leading-8 text-[var(--graphite)] tnum">
            {org.alerts30d}
          </p>
          <p className="mt-0.5 text-[12px] text-[var(--signal-ink)]">
            {org.cancelledAttempts} cancelled attempts
          </p>
        </div>
      </div>

      {/* 3. Two-Column Split Grid */}
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        {/* Left Card: Members */}
        <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-5">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Members</h2>
          </div>
          <ul className="divide-y divide-[var(--line)]">
            {org.members.map((m) => (
              <li key={m.id}>
                <Link
                  to={`/admin/users/${m.id}`}
                  className="flex h-14 items-center gap-3 px-5 transition-colors hover:bg-[var(--surface-2)]"
                >
                  <Avatar name={m.name} src={m.avatarUrl} size={28} />
                  <span className="flex-1 text-[14px] font-medium text-[var(--graphite)]">
                    {m.name}
                  </span>
                  <span className="text-[13px] text-[var(--muted)]">{m.role}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* Right Card: Recent Exams */}
        <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-5">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Recent exams</h2>
          </div>
          <ul className="divide-y divide-[var(--line)]">
            {org.recentExams.map((exam) => (
              <li key={exam.id} className="flex h-14 items-center gap-3 px-5 text-[14px]">
                <span className="flex-1 truncate font-medium text-[var(--graphite)]">
                  {exam.title}
                </span>
                <ExamStatusChip status={exam.status} />
              </li>
            ))}
          </ul>
        </section>

        {/* Full-Width Card: Usage */}
        <section className="rounded-[10px] border border-[var(--line)] bg-[var(--surface)] xl:col-span-2">
          <div className="flex h-14 items-center justify-between border-b border-[var(--line)] px-5">
            <h2 className="text-[16px] font-semibold text-[var(--graphite)]">Usage</h2>
          </div>
          <div className="p-5">
            <BarChart label="Attempts per week" data={org.usage} height={120} />
          </div>
        </section>
      </div>

      {/* ─── 4. Modals ──────────────────────────────────────────────────────── */}

      {/* Suspend Modal */}
      {modalType === 'suspend' && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[var(--graphite)]/40 transition-opacity"
            onClick={() => setModalType(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Suspend organization?"
            className="relative w-full max-w-lg rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5">
              <h2 className="text-[18px] font-semibold text-[var(--oxide)]">
                Suspend organization?
              </h2>
              <button
                type="button"
                onClick={() => setModalType(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="px-6 py-4 text-[14px] text-[var(--ink-2)]">
              <div className="space-y-4">
                <div>
                  Members cannot create or publish exams. Open exams continue until their window closes.
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="cmt" className="text-[14px] font-medium text-[var(--graphite)]">
                    Comment
                  </label>
                  <textarea
                    id="cmt"
                    rows={3}
                    value={suspendComment}
                    onChange={(e) => setSuspendComment(e.target.value)}
                    placeholder="Enter reason for suspension..."
                    className="w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] p-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] focus:border-[var(--evergreen)] focus:outline-none"
                  />
                  <p className="text-[12px] text-[var(--muted)]">
                    Required. Recorded in the audit trail and shown in the integrity report.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--line)] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setModalType(null)
                  setSuspendComment('')
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-2)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={suspendComment.trim().length <= 3}
                onClick={handleConfirmSuspend}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--oxide)] bg-[var(--oxide)] px-4 text-[14px] font-medium text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Suspend
              </button>
            </div>
          </div>
        </div>
      )}
      {modalType === 'reactivate' && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[var(--graphite)]/40 transition-opacity"
            onClick={() => setModalType(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Reactivate organization?"
            className="relative w-full max-w-lg rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5">
              <h2 className="text-[18px] font-semibold text-[var(--graphite)]">
                Reactivate organization?
              </h2>
              <button
                type="button"
                onClick={() => setModalType(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <Icon name="x" size={16} />
              </button>
            </div>
            <div className="px-6 py-4 text-[14px] text-[var(--ink-2)] space-y-3">
              <p>
                Members of <span className="font-medium text-[var(--graphite)]">{org.name}</span> will be
                able to create and publish exams again immediately.
              </p>
              {org.suspendReason && (
                <p className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-[13px] text-[var(--muted)]">
                  Previous suspension reason: <span className="text-[var(--ink-2)]">{org.suspendReason}</span>
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 border-t border-[var(--line)] px-6 py-4">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-2)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReactivate}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--evergreen)] bg-[var(--evergreen)] px-4 text-[14px] font-medium text-white hover:bg-[var(--evergreen-700)]"
              >
                Reactivate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {modalType === 'delete' && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-[var(--graphite)]/40 transition-opacity"
            onClick={() => setModalType(null)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete organization?"
            className="relative w-full max-w-lg rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 px-6 pt-5">
              <h2 className="text-[18px] font-semibold text-[var(--oxide)]">
                Delete organization?
              </h2>
              <button
                type="button"
                onClick={() => setModalType(null)}
                aria-label="Close dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-2)]"
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="px-6 py-4 text-[14px] text-[var(--ink-2)]">
              <div className="space-y-4">
                <div>
                  All {org.examsCount} exams, results, and invitations will be deleted after a 14-day
                  recovery period. Members keep their accounts.
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="ttc" className="text-[14px] font-medium text-[var(--graphite)]">
                    Type "{org.name}" to confirm
                  </label>
                  <input
                    id="ttc"
                    type="text"
                    autoComplete="off"
                    value={deleteInput}
                    onChange={(e) => setDeleteInput(e.target.value)}
                    placeholder={org.name}
                    className="h-10 w-full rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[14px] text-[var(--graphite)] placeholder:text-[var(--muted)] focus:border-[var(--evergreen)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[var(--line)] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setModalType(null)
                  setDeleteInput('')
                }}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-[14px] font-medium text-[var(--graphite)] hover:bg-[var(--surface-2)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteInput !== org.name}
                onClick={handleConfirmDelete}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--oxide)] bg-[var(--oxide)] px-4 text-[14px] font-medium text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Delete organization
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
