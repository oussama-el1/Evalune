import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import type { ExamStatus, ExamType } from '@evalune/contracts'
import { cx, Icon, IconButton, Menu, PageHeader, type MenuItem } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { useFollowOrganization } from '@/features/organizations/follow-organization'
import { formatWindow } from './exam-dates'
import { ExamStatusChip } from './ExamStatusChip'
import { OpenMonitorButton } from '@/features/live-monitor/OpenMonitorButton'
import { EXAM_TABS, examTabPath, isTabBuilt, tabUnavailableReason, type ExamTabId } from './exam-tabs'

export interface ExamHeaderExam {
  id: string
  title: string
  status: ExamStatus
  type: ExamType
  code: string | null
  url?: string
  windowStartsAt: string | null
  windowEndsAt: string | null
  organizationId?: string
}

/**
 * The top of every page of one exam
 */
export function ExamHeader({ exam, active, actions, breadcrumb, menuItems = [] }: {
  exam: ExamHeaderExam
  active: ExamTabId
  actions?: ReactNode
  breadcrumb?: ReactNode
  menuItems?: MenuItem[]
}) {
  const toast = useToast()
  useFollowOrganization(exam.organizationId)

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      toast.show({ tone: 'success', title: 'Link copied', body: url })
    } catch {
      toast.show({ tone: 'error', title: "The link wasn't copied", body: url })
    }
  }

  const url = exam.url ?? (exam.code ? examLink(exam.code) : null)
  const items: MenuItem[] = [
    ...menuItems,
    ...(url ? [{ label: 'Copy exam link', icon: 'link' as const, onSelect: () => void copyLink(url) }] : []),
  ]

  return (
    <>
      <PageHeader
        breadcrumb={breadcrumb ?? <Breadcrumb title={exam.title} />}
        title={exam.title}
        description={<ExamFacts exam={exam} />}
        actions={
          <>
            {active !== 'monitor' && exam.organizationId && (exam.status === 'published' || exam.status === 'open') && isTabBuilt('monitor') && (
              <OpenMonitorButton examId={exam.id} organizationId={exam.organizationId} />
            )}
            {actions}
            {items.length > 0 && (
              <Menu label="Exam actions" items={items} trigger={(props) => <IconButton {...props} icon="more" label="Exam actions" />} />
            )}
          </>
        }
      />
      <ExamTabs examId={exam.id} status={exam.status} active={active} />
    </>
  )
}

function examLink(code: string): string {
  return `${window.location.origin}/exam/${encodeURIComponent(code)}`
}

function Breadcrumb({ title }: { title: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
      <ol className="flex min-w-0 items-center gap-1.5">
        <li><Link to="/teacher/exams" className="hover:text-ink">Exams</Link></li>
        <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
        <li className="truncate text-ink-2" aria-current="page">{title}</li>
      </ol>
    </nav>
  )
}

function ExamFacts({ exam }: { exam: ExamHeaderExam }) {
  const windowText = exam.windowStartsAt && exam.windowEndsAt ? formatWindow(exam.windowStartsAt, exam.windowEndsAt) : 'No window set'
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted">
      <ExamStatusChip status={exam.status} />
      <span className="flex items-center gap-1">
        <Icon name={exam.type === 'remote' ? 'wifi' : 'pin'} size={13} />
        {exam.type === 'remote' ? 'Remote' : 'On site'}
      </span>
      <span>{windowText}</span>
      {exam.code && <span className="font-mono">{exam.code}</span>}
    </span>
  )
}

function ExamTabs({ examId, status, active }: { examId: string; status: ExamStatus; active: ExamTabId }) {
  return (
    <nav aria-label="Exam sections" className="-mt-2 mb-6">
      <ul className="scroll-quiet flex gap-6 overflow-x-auto border-b border-line">
        {EXAM_TABS.map((tab) => {
          const reason = tabUnavailableReason(tab, status)
          const isActive = tab.id === active
          const look = cx('relative flex h-11 items-center whitespace-nowrap text-[14px]', isActive ? 'font-semibold text-ink' : 'text-muted')
          return (
            <li key={tab.id}>
              {reason && (!isActive || !tab.built) ? (
                <span aria-disabled="true" title={reason} className={cx(look, 'cursor-not-allowed', !isActive && 'opacity-40')}>{tab.label}</span>
              ) : (
                <NavLink to={examTabPath(examId, tab)} end aria-current={isActive ? 'page' : undefined} className={cx(look, !isActive && 'hover:text-ink')}>
                  {tab.label}
                  {isActive && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-ever" />}
                </NavLink>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
