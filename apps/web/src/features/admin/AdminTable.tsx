import type { ReactNode } from 'react'
import { Icon } from '@evalune/ui'
import { getVisiblePages } from '@evalune/contracts'
import { useFitToWindow } from '@/lib/useFitToWindow'

/** Rows asked for on every admin list page; the table scrolls inside its panel. */
export const ADMIN_PAGE_SIZE = 25

/** Class for a sticky column heading in an admin table. */
export const ADMIN_TH =
  'sticky top-0 z-10 h-10 whitespace-nowrap border-b border-line bg-surface-2 px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-muted'

/**
 * The panel around an admin table. On wide screens it fills the window down to the footer:
 * the toolbar and the page buttons stay in place and only the rows scroll.
 */
export function AdminTableFrame({ label, title, toolbar, footer, children }: {
  label: string
  title?: string
  toolbar?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  const frame = useFitToWindow<HTMLElement>({ minHeight: 420, property: 'height' })

  return (
    <section ref={frame} aria-label={label} className="flex flex-col overflow-hidden rounded-[10px] border border-line bg-surface">
      {title && (
        <h2 className="flex min-h-14 shrink-0 items-center border-b border-line px-5 text-card font-semibold text-ink">{title}</h2>
      )}
      {toolbar && <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line p-3">{toolbar}</div>}
      <div role="region" aria-label={`${label} rows`} tabIndex={0} className="scroll-quiet max-h-[560px] min-h-0 flex-1 overflow-auto xl:max-h-none">
        {children}
      </div>
      {footer}
    </section>
  )
}

/** The page buttons under an admin table, with a summary such as "Page 2 of 9 · 210 users". */
export function AdminPagination({ page, pageCount, summary, onPage, busy = false }: {
  page: number
  pageCount: number
  summary: string
  onPage: (page: number) => void
  busy?: boolean
}) {
  const lastPage = Math.max(1, pageCount)

  return (
    <nav aria-label="Pagination" className="flex h-12 shrink-0 items-center justify-between gap-3 border-t border-line px-4 text-[13px] text-muted">
      <span className="tnum" aria-live="polite">{summary}</span>
      <div className="flex items-center gap-1">
        <PageArrow label="Previous page" icon="chevronL" disabled={busy || page <= 1} onClick={() => onPage(page - 1)} />
        {getVisiblePages(page, lastPage).map((item, index) =>
          item === '...'
            ? <span key={`gap-${index}`} className="px-1">…</span>
            : <PageNumber key={item} page={item} current={item === page} disabled={busy} onClick={() => onPage(item)} />,
        )}
        <PageArrow label="Next page" icon="chevronR" disabled={busy || page >= lastPage} onClick={() => onPage(page + 1)} />
      </div>
    </nav>
  )
}

function PageArrow({ label, icon, disabled, onClick }: {
  label: string
  icon: 'chevronL' | 'chevronR'
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-canvas hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon name={icon} size={16} />
    </button>
  )
}

function PageNumber({ page, current, disabled, onClick }: {
  page: number
  current: boolean
  disabled: boolean
  onClick: () => void
}) {
  const look = current ? 'bg-ever-100 font-semibold text-ever' : 'text-ink-2 hover:bg-canvas'
  return (
    <button
      type="button"
      aria-current={current ? 'page' : undefined}
      disabled={disabled && !current}
      onClick={onClick}
      className={`h-8 min-w-8 rounded-md px-2 font-mono text-[13px] tnum transition-colors ${look}`}
    >
      {page}
    </button>
  )
}

/** The error line shown above an admin table when a request fails. */
export function AdminLoadError({ message }: { message: string }) {
  return (
    <div role="alert" className="mb-6 flex items-center gap-3 rounded-lg border border-oxide/30 bg-oxide-100/60 px-4 py-3 text-[14px] text-ink">
      <Icon name="alert" className="text-oxide" />
      <span>{message}</span>
    </div>
  )
}

const CONTROL =
  'h-10 rounded-lg border border-line-strong bg-surface text-[14px] text-ink transition-colors focus:border-ever focus:outline-none focus:ring-2 focus:ring-ever/15'

/** The search box at the start of an admin table toolbar. */
export function AdminSearch({ label, value, onChange }: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <span className="relative inline-flex w-full sm:w-72">
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${CONTROL} w-full pl-9 pr-3 placeholder:text-muted/80`}
      />
    </span>
  )
}

export interface AdminSelectOption {
  value: string
  label: string
}

/** A filter dropdown in an admin table toolbar. The empty value means "all". */
export function AdminSelect({ label, value, options, onChange }: {
  label: string
  value: string
  options: AdminSelectOption[]
  onChange: (value: string) => void
}) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${CONTROL} cursor-pointer appearance-none pl-3 pr-9`}
      >
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
      <Icon name="chevronD" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  )
}

/** Header cell whose button sorts the table by one column. */
export function SortableTh<Field extends string>({ field, label, sortBy, sortDir, onSort }: {
  field: Field
  label: string
  sortBy: Field
  sortDir: 'asc' | 'desc'
  onSort: (field: Field) => void
}) {
  const active = sortBy === field
  const ariaSort = active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined
  const icon = active && sortDir === 'asc' ? 'chevronU' : 'chevronD'

  return (
    <th scope="col" aria-sort={ariaSort} className={ADMIN_TH}>
      <button type="button" onClick={() => onSort(field)} className="inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-ink">
        {label}
        <Icon name={icon} size={12} className={active ? 'text-ink' : 'opacity-40'} />
      </button>
    </th>
  )
}
