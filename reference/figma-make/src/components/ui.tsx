import { Children, isValidElement, useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes } from 'react'
import Icon, { type IconName } from '../foundations/Icons'
import { EmptyArt } from '../foundations/Logo'
import { useStore } from '../lib/store'
import Link from '../lib/router'
import type { AttemptStatus, ExamStatus } from '../data/sample'

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(' ')

/* Buttons */
type BtnVariant = 'primary' | 'secondary' | 'tertiary' | 'danger' | 'success'
export function Button({ variant = 'secondary', size = 'md', icon, iconRight, loading, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; iconRight?: IconName; loading?: boolean }) {
  const v = {
    primary: 'bg-ever text-white hover:bg-ever-700 active:translate-y-px border border-ever',
    secondary: 'bg-surface text-ink border border-line-strong hover:bg-surface-2 hover:border-ink-2/40',
    tertiary: 'text-ever hover:bg-ever-50 border border-transparent',
    danger: 'bg-oxide text-white border border-oxide hover:brightness-95',
    success: 'bg-leaf-100 text-leaf border border-leaf/30',
  }[variant]
  const s = { sm: 'h-8 px-3 text-meta gap-1.5', md: 'h-10 px-4 text-[14px] gap-2', lg: 'h-12 px-5 text-body gap-2' }[size]
  return (
    <button {...rest} disabled={rest.disabled || loading}
      className={cx('inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background,border,transform,color] duration-150 ease-out disabled:opacity-50 disabled:cursor-not-allowed', v, s, className)}>
      {loading ? <Spinner /> : icon && <Icon name={icon} size={size === 'sm' ? 16 : 18} />}
      {children}
      {iconRight && !loading && <Icon name={iconRight} size={16} />}
    </button>
  )
}
export function LinkButton({ to, variant = 'secondary', size = 'md', icon, children, className }: { to: string; variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; children: ReactNode; className?: string }) {
  const v = { primary: 'bg-ever text-white hover:bg-ever-700 border border-ever', secondary: 'bg-surface text-ink border border-line-strong hover:bg-surface-2', tertiary: 'text-ever hover:bg-ever-50', danger: 'bg-oxide text-white', success: 'bg-leaf-100 text-leaf' }[variant]
  const s = { sm: 'h-8 px-3 text-meta gap-1.5', md: 'h-10 px-4 text-[14px] gap-2', lg: 'h-12 px-5 text-body gap-2' }[size]
  return <Link to={to} className={cx('inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap transition-colors duration-150', v, s, className)}>{icon && <Icon name={icon} size={16} />}{children}</Link>
}
export function IconButton({ icon, label, onClick, className, tone }: { icon: IconName; label: string; onClick?: () => void; className?: string; tone?: 'danger' }) {
  return (
    <span className="relative group inline-flex">
      <button aria-label={label} onClick={onClick} className={cx('h-9 w-9 inline-flex items-center justify-center rounded-lg text-ink-2 hover:bg-canvas hover:text-ink transition-colors duration-150', tone === 'danger' && 'hover:text-oxide', className)}>
        <Icon name={icon} />
      </button>
      <Tip>{label}</Tip>
    </span>
  )
}
export function Tip({ children, side = 'bottom' }: { children: ReactNode; side?: 'bottom' | 'right' }) {
  return <span role="tooltip" className={cx('pointer-events-none absolute z-50 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[12px] text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100',
    side === 'bottom' ? 'top-full mt-1.5 left-1/2 -translate-x-1/2' : 'left-full ml-2 top-1/2 -translate-y-1/2')}>{children}</span>
}
export function Spinner({ className = '' }: { className?: string }) {
  return <svg className={'animate-spin ' + className} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" strokeOpacity=".25" strokeWidth="2" fill="none" /><path d="M14 8a6 6 0 0 0-6-6" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
}

/* Form fields */
export function Field({ label, hint, error, children, htmlFor, optional }: { label: string; hint?: string; error?: string; children: ReactNode; htmlFor?: string; optional?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[14px] font-medium text-ink">{label}{optional && <span className="ml-1 font-normal text-muted">Optional</span>}</label>
      {children}
      {error ? <p className="flex items-center gap-1.5 text-meta text-oxide" role="alert"><Icon name="alert" size={14} />{error}</p> : hint && <p className="text-meta text-muted">{hint}</p>}
    </div>
  )
}
const inputCls = 'h-10 w-full rounded-lg border bg-surface px-3 text-[14px] text-ink placeholder:text-muted/80 transition-colors duration-150 focus:outline-none focus:border-ever focus:ring-2 focus:ring-ever/15 disabled:bg-canvas disabled:text-muted'
export function Input({ invalid, className, mono, ...rest }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; mono?: boolean }) {
  return <input {...rest} aria-invalid={invalid || undefined} className={cx(inputCls, invalid ? 'border-oxide' : 'border-line-strong', mono && 'font-mono', className)} />
}
export function Textarea({ invalid, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea {...rest} className={cx(inputCls, 'h-auto min-h-24 py-2 leading-[22px]', invalid ? 'border-oxide' : 'border-line-strong', className)} />
}
export function Select({ options, value, onChange, className, ariaLabel }: { options: string[]; value: string; onChange: (v: string) => void; className?: string; ariaLabel?: string }) {
  return (
    <span className={cx('relative inline-flex', className)}>
      <select aria-label={ariaLabel} value={value} onChange={e => onChange(e.target.value)} className={cx(inputCls, 'border-line-strong appearance-none pr-9 cursor-pointer')}>
        {options.map(o => <option key={o}>{o}</option>)}
      </select>
      <Icon name="chevronD" size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </span>
  )
}
export function SearchInput({ value, onChange, placeholder = 'Search', className }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <span className={cx('relative inline-flex', className)}>
      <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" aria-label={placeholder} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={cx(inputCls, 'border-line-strong pl-9')} />
    </span>
  )
}
export function Checkbox({ checked, onChange, label, disabled, indeterminate }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean; indeterminate?: boolean }) {
  return (
    <label className={cx('inline-flex items-center gap-2.5 text-[14px] cursor-pointer select-none', disabled && 'opacity-50 cursor-not-allowed')}>
      <span className="relative inline-flex">
        <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} aria-label={typeof label === 'string' ? undefined : 'Select'} />
        <span className={cx('h-[18px] w-[18px] rounded-[4px] border transition-colors duration-150 flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-ever peer-focus-visible:ring-offset-2', checked || indeterminate ? 'bg-ever border-ever text-white' : 'border-line-strong bg-surface')}>
          {checked && <svg width="12" height="12" viewBox="0 0 12 12"><path className="anim-draw" d="M2.5 6.2L5 8.5l4.5-5" stroke="currentColor" strokeWidth="1.75" fill="none" strokeLinecap="square" /></svg>}
          {!checked && indeterminate && <span className="h-0.5 w-2 bg-white" />}
        </span>
      </span>
      {label}
    </label>
  )
}
export function Radio({ checked, onChange, label, name, desc }: { checked: boolean; onChange: () => void; label: ReactNode; name: string; desc?: string }) {
  return (
    <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span className={cx('mt-0.5 h-[18px] w-[18px] shrink-0 rounded-full border flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-ever peer-focus-visible:ring-offset-2', checked ? 'border-ever' : 'border-line-strong')}>{checked && <span className="h-2 w-2 rounded-full bg-ever" />}</span>
      <span><span className="text-ink">{label}</span>{desc && <span className="block text-meta text-muted">{desc}</span>}</span>
    </label>
  )
}
export function Switch({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <label className="flex items-start justify-between gap-6 cursor-pointer py-1">
      <span><span className="block text-[14px] font-medium text-ink">{label}</span>{desc && <span className="block text-meta text-muted mt-0.5">{desc}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 h-6 w-10 shrink-0 rounded-full transition-colors duration-180', checked ? 'bg-ever' : 'bg-line-strong')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-180 ease-out flex items-center justify-center', checked ? 'translate-x-[18px]' : 'translate-x-0.5')}>
          {checked && <svg width="10" height="10" viewBox="0 0 12 12"><path d="M2.5 6.2L5 8.5l4.5-5" stroke="var(--evergreen)" strokeWidth="2" fill="none" /></svg>}
        </span>
      </button>
    </label>
  )
}
export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: { options: T[]; value: T; onChange: (v: T) => void; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-lg border border-line-strong bg-canvas p-0.5">
      {options.map(o => (
        <button key={o} role="radio" aria-checked={o === value} onClick={() => onChange(o)}
          className={cx('h-8 px-3 rounded-md text-meta font-medium transition-colors duration-150', o === value ? 'bg-surface text-ink shadow-[0_0_0_1px_var(--line)]' : 'text-muted hover:text-ink')}>{o}</button>
      ))}
    </div>
  )
}

/* Status chips: icon + text + color */
const examTone: Record<ExamStatus, [string, IconName]> = {
  Draft: ['text-ink-2 bg-canvas border-line-strong', 'edit'],
  Published: ['text-ocean bg-ocean-100 border-ocean/25', 'calendar'],
  Open: ['text-leaf bg-leaf-100 border-leaf/25', 'play'],
  Closed: ['text-ink-2 bg-surface border-line-strong', 'stop'],
  'In review': ['text-signal-ink bg-signal-100 border-signal/40', 'grading'],
  'Results published': ['text-ever bg-ever-100 border-ever/25', 'check'],
}
const attemptTone: Record<AttemptStatus, [string, IconName]> = {
  Invited: ['text-ink-2 bg-canvas border-line-strong', 'invite'],
  Ready: ['text-ocean bg-ocean-100 border-ocean/25', 'check'],
  'In progress': ['text-leaf bg-leaf-100 border-leaf/25', 'play'],
  Disconnected: ['text-signal-ink bg-signal-100 border-signal/40', 'wifiOff'],
  Locked: ['text-oxide bg-oxide-100 border-oxide/25', 'lock'],
  Submitted: ['text-ever bg-ever-100 border-ever/25', 'send'],
  Flagged: ['text-oxide bg-oxide-100 border-oxide/25', 'flag'],
  Graded: ['text-ink bg-surface border-line-strong', 'grading'],
}
export function Chip({ tone = 'neutral', icon, children }: { tone?: 'neutral' | 'info' | 'success' | 'warning' | 'error' | 'brand'; icon?: IconName; children: ReactNode }) {
  const t = { neutral: 'text-ink-2 bg-canvas border-line-strong', info: 'text-ocean bg-ocean-100 border-ocean/25', success: 'text-leaf bg-leaf-100 border-leaf/25', warning: 'text-signal-ink bg-signal-100 border-signal/40', error: 'text-oxide bg-oxide-100 border-oxide/25', brand: 'text-ever bg-ever-100 border-ever/25' }[tone]
  return <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[12px] font-medium whitespace-nowrap', t)}>{icon && <Icon name={icon} size={13} />}{children}</span>
}
export function ExamStatusChip({ status }: { status: ExamStatus }) {
  const [c, i] = examTone[status]
  return <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[12px] font-medium whitespace-nowrap', c)}><Icon name={i} size={13} />{status}</span>
}
export function AttemptStatusChip({ status }: { status: AttemptStatus }) {
  const [c, i] = attemptTone[status]
  return <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[12px] font-medium whitespace-nowrap', c)}><Icon name={i} size={13} />{status}</span>
}
export function Dot({ online, label }: { online: boolean; label?: string }) {
  return <span className="inline-flex items-center gap-1.5 text-meta text-muted"><span className={cx('h-2 w-2 rounded-full', online ? 'bg-leaf' : 'border border-muted')} aria-hidden="true" />{label ?? (online ? 'Online' : 'Offline')}</span>
}

/* Notices */
export function Notice({ tone = 'info', title, children, action }: { tone?: 'info' | 'success' | 'warning' | 'error'; title: string; children?: ReactNode; action?: ReactNode }) {
  const t = { info: ['border-ocean/30 bg-ocean-100/60', 'text-ocean', 'info'], success: ['border-leaf/30 bg-leaf-100/60', 'text-leaf', 'check'], warning: ['border-signal/50 bg-signal-100/70', 'text-signal-ink', 'alert'], error: ['border-oxide/30 bg-oxide-100/60', 'text-oxide', 'alert'] }[tone] as [string, string, IconName]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('flex gap-3 rounded-lg border px-4 py-3', t[0])}>
      <Icon name={t[2]} className={cx('mt-0.5', t[1])} />
      <div className="flex-1 min-w-0"><p className="text-[14px] font-semibold text-ink">{title}</p>{children && <div className="text-[14px] text-ink-2 mt-0.5">{children}</div>}</div>
      {action}
    </div>
  )
}

/* Layout */
export function PageHeader({ title, eyebrow, desc, actions, crumbs }: { title: string; eyebrow?: string; desc?: ReactNode; actions?: ReactNode; crumbs?: { label: string; to?: string }[] }) {
  return (
    <header className="mb-6">
      {crumbs && <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 text-meta text-muted">{crumbs.map((c, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && <Icon name="chevronR" size={12} />}{c.to ? <Link to={c.to} className="hover:text-ink underline-offset-2 hover:underline">{c.label}</Link> : <span className="text-ink-2">{c.label}</span>}</span>)}</nav>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-meta font-medium uppercase tracking-[0.08em] text-muted mb-1">{eyebrow}</p>}
          <h1 className="text-[26px] leading-[34px] md:text-title font-semibold tracking-[-0.015em] text-ink">{title}</h1>
          {desc && <p className="mt-1.5 text-body text-muted max-w-2xl">{desc}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
export function Panel({ title, actions, children, className, pad = true, sub }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean; sub?: string }) {
  return (
    <section className={cx('rounded-[10px] border border-line bg-surface', className)}>
      {title && <div className="flex items-center justify-between gap-3 border-b border-line px-5 h-14"><div><h2 className="text-card font-semibold text-ink">{title}</h2>{sub && <p className="text-meta text-muted -mt-0.5">{sub}</p>}</div>{actions}</div>}
      <div className={pad ? 'p-5' : ''}>{children}</div>
    </section>
  )
}
export function KPI({ label, value, delta, tone, icon }: { label: string; value: string | number; delta?: string; tone?: 'up' | 'down' | 'warn'; icon?: IconName }) {
  return (
    <div className="bg-surface px-5 py-4">
      <p className="flex items-center gap-1.5 text-meta text-muted">{icon && <Icon name={icon} size={14} />}{label}</p>
      <p className="mt-1 font-mono text-[26px] leading-8 font-medium text-ink tnum">{value}</p>
      {delta && <p className={cx('text-meta mt-0.5', tone === 'down' ? 'text-oxide' : tone === 'warn' ? 'text-signal-ink' : 'text-leaf')}>{delta}</p>}
    </div>
  )
}
export function KPIRow({ children, cols = 4 }: { children: ReactNode; cols?: number }) {
  const g = { 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6', 9: 'lg:grid-cols-9' }[cols] || 'lg:grid-cols-4'
  return <div className={cx('grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line', g)}>{children}</div>
}
export function Progress({ value, max = 100, tone = 'brand', label }: { value: number; max?: number; tone?: 'brand' | 'warn' | 'error'; label?: string }) {
  const pct = Math.min(100, Math.round((value / max) * 100))
  return <div role="progressbar" aria-valuenow={value} aria-valuemax={max} aria-label={label} className="h-1.5 w-full rounded-full bg-canvas overflow-hidden border border-line/60"><div className={cx('h-full rounded-full transition-[width] duration-500 ease-out', tone === 'brand' ? 'bg-ever' : tone === 'warn' ? 'bg-signal' : 'bg-oxide')} style={{ width: pct + '%' }} /></div>
}
export function Avatar({ name, size = 32, src }: { name: string; size?: number; src?: string }) {
  const initials = name.replace('Dr. ', '').split(' ').map(s => s[0]).slice(0, 2).join('')
  const hues = ['#E3EEEA', '#E2ECF1', '#F0EDE4', '#E8E6EE', '#E1F0E9']
  const bg = hues[name.length % hues.length]
  return src ? <img src={src} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} /> :
    <span aria-hidden="true" className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-ink-2" style={{ width: size, height: size, background: bg, fontSize: size * 0.38 }}>{initials}</span>
}
export function Tabs({ tabs, value, onChange }: { tabs: { id: string; label: string; disabled?: boolean; count?: number }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="flex gap-6 border-b border-line overflow-x-auto scroll-quiet">
      {tabs.map(t => (
        <button key={t.id} role="tab" aria-selected={t.id === value} disabled={t.disabled} onClick={() => onChange(t.id)}
          title={t.disabled ? 'Not available for the current exam status' : undefined}
          className={cx('relative h-11 whitespace-nowrap text-[14px] transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed', t.id === value ? 'text-ink font-semibold' : 'text-muted hover:text-ink')}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 font-mono text-meta text-muted">{t.count}</span>}
          {t.id === value && <span className="absolute inset-x-0 -bottom-px h-[3px] bg-ever" />}
        </button>
      ))}
    </div>
  )
}
export function Pagination({ page, pages, onPage, total, label = 'results' }: { page: number; pages: number; onPage: (p: number) => void; total: number; label?: string }) {
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-4 h-12 text-meta text-muted">
      <span className="tnum">Page {page} of {pages} · {total} {label}</span>
      <div className="flex items-center gap-1">
        <button aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-canvas disabled:opacity-40"><Icon name="chevronL" size={16} /></button>
        {Array.from({ length: pages }, (_, i) => i + 1).map(p => <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)} className={cx('h-8 min-w-8 px-2 rounded-md font-mono tnum', p === page ? 'bg-ever-100 text-ever font-semibold' : 'hover:bg-canvas text-ink-2')}>{p}</button>)}
        <button aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className="h-8 w-8 inline-flex items-center justify-center rounded-md hover:bg-canvas disabled:opacity-40"><Icon name="chevronR" size={16} /></button>
      </div>
    </nav>
  )
}
export function Th({ children, className, sort, onSort, dir }: { children?: ReactNode; className?: string; sort?: boolean; onSort?: () => void; dir?: 'asc' | 'desc' | null }) {
  return <th scope="col" aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined} className={cx('sticky top-0 z-10 bg-surface-2 h-10 px-4 text-left text-[12px] font-semibold uppercase tracking-[0.06em] text-muted border-b border-line whitespace-nowrap', className)}>
    {sort ? <button onClick={onSort} className="inline-flex items-center gap-1 hover:text-ink">{children}<Icon name={dir === 'asc' ? 'chevronU' : 'chevronD'} size={12} className={dir ? 'text-ink' : 'opacity-40'} /></button> : children}
  </th>
}
export function Td({ children, className, mono }: { children?: ReactNode; className?: string; mono?: boolean }) {
  return <td className={cx('h-12 px-4 text-[14px] text-ink-2 border-b border-line whitespace-nowrap', mono && 'font-mono tnum text-[13px]', className)}>{children}</td>
}
export function TableWrap({ children, className }: { children: ReactNode; className?: string }) {
  const content = Children.toArray(children)
  const hasTable = content.length === 1 && isValidElement(content[0]) && content[0].type === 'table'
  return <div className={cx('overflow-auto scroll-quiet', className)}>{hasTable ? children : <table className="w-full border-collapse">{children}</table>}</div>
}

export function EmptyState({ title, body, action, art = 'page' }: { title: string; body: string; action?: ReactNode; art?: 'page' | 'search' | 'lock' | 'upload' }) {
  return (
    <div className="flex flex-col items-center text-center py-14 px-6">
      <EmptyArt variant={art} />
      <h3 className="mt-4 text-card font-semibold text-ink">{title}</h3>
      <p className="mt-1 max-w-sm text-[14px] text-muted">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
export function Skeleton({ className }: { className?: string }) { return <div className={cx('skeleton h-4', className)} /> }

/* Overlays */
function useEsc(open: boolean, onClose: () => void) {
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [open, onClose])
}
export function Modal({ open, onClose, title, children, footer, width = 'max-w-lg', tone }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; width?: string; tone?: 'danger' }) {
  useEsc(open, onClose)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (open) ref.current?.querySelector<HTMLElement>('input,textarea,button:not([data-close])')?.focus() }, [open])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/40 anim-fade" onClick={onClose} />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className={cx('relative w-full rounded-xl bg-surface shadow-[0_24px_64px_-16px_rgba(23,27,26,.35)] anim-pop', width)}>
        <div className="flex items-start justify-between gap-4 px-6 pt-5">
          <h2 className={cx('text-section font-semibold', tone === 'danger' ? 'text-oxide' : 'text-ink')}>{title}</h2>
          <button data-close aria-label="Close dialog" onClick={onClose} className="h-9 w-9 -mr-2 inline-flex items-center justify-center rounded-lg text-muted hover:bg-canvas"><Icon name="x" /></button>
        </div>
        <div className="px-6 py-4 text-[14px] text-ink-2">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  )
}
export function Confirm({ open, onClose, onConfirm, title, body, confirmLabel, danger, typeToConfirm, requireComment }: { open: boolean; onClose: () => void; onConfirm: (comment?: string) => void; title: string; body: ReactNode; confirmLabel: string; danger?: boolean; typeToConfirm?: string; requireComment?: boolean }) {
  const [typed, setTyped] = useState(''); const [comment, setComment] = useState('')
  const ok = (!typeToConfirm || typed === typeToConfirm) && (!requireComment || comment.trim().length > 3)
  return (
    <Modal open={open} onClose={onClose} title={title} tone={danger ? 'danger' : undefined}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!ok} onClick={() => { onConfirm(comment); setTyped(''); setComment(''); onClose() }}>{confirmLabel}</Button></>}>
      <div className="space-y-4">
        <div>{body}</div>
        {typeToConfirm && <Field label={`Type "${typeToConfirm}" to confirm`} htmlFor="ttc"><Input id="ttc" value={typed} onChange={e => setTyped(e.target.value)} autoComplete="off" /></Field>}
        {requireComment && <Field label="Comment" hint="Required. Recorded in the audit trail and shown in the integrity report." htmlFor="cmt"><Textarea id="cmt" value={comment} onChange={e => setComment(e.target.value)} /></Field>}
      </div>
    </Modal>
  )
}
export function Drawer({ open, onClose, title, children, footer, sub }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; sub?: ReactNode }) {
  useEsc(open, onClose)
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-ink/25 anim-fade" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title} className="absolute right-0 top-0 h-full w-full max-w-[480px] bg-surface border-l border-line flex flex-col anim-slide">
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div><h2 className="text-section font-semibold text-ink">{title}</h2>{sub && <div className="text-meta text-muted mt-0.5">{sub}</div>}</div>
          <button aria-label="Close panel" onClick={onClose} className="h-9 w-9 -mr-2 inline-flex items-center justify-center rounded-lg text-muted hover:bg-canvas"><Icon name="x" /></button>
        </div>
        <div className="flex-1 overflow-y-auto scroll-quiet px-6 py-5">{children}</div>
        {footer && <div className="border-t border-line px-6 py-4 flex flex-wrap gap-2 justify-end">{footer}</div>}
      </aside>
    </div>
  )
}
export function Menu({ trigger, items, align = 'right' }: { trigger: (open: () => void) => ReactNode; items: { label: string; icon?: IconName; onClick: () => void; danger?: boolean; disabled?: boolean }[]; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const f = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [open])
  useEsc(open, () => setOpen(false))
  return (
    <div ref={ref} className="relative inline-flex">
      {trigger(() => setOpen(o => !o))}
      {open && <div role="menu" className={cx('absolute top-full mt-1 z-50 min-w-48 rounded-lg border border-line bg-surface py-1 shadow-[0_12px_32px_-12px_rgba(23,27,26,.28)] anim-pop', align === 'right' ? 'right-0' : 'left-0')}>
        {items.map(it => <button key={it.label} role="menuitem" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick() }} className={cx('flex w-full items-center gap-2.5 px-3 h-9 text-[14px] text-left hover:bg-canvas disabled:opacity-40', it.danger ? 'text-oxide' : 'text-ink')}>{it.icon && <Icon name={it.icon} size={16} />}{it.label}</button>)}
      </div>}
    </div>
  )
}

export function Toaster() {
  const { toasts, dismiss } = useStore()
  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map(t => {
        const c = { success: ['text-leaf', 'check'], info: ['text-ocean', 'info'], warning: ['text-signal-ink', 'alert'], error: ['text-oxide', 'alert'] }[t.tone] as [string, IconName]
        return (
          <div key={t.id} role="status" className="anim-toast flex gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-[0_12px_32px_-12px_rgba(23,27,26,.3)]">
            <Icon name={c[1]} className={cx('mt-0.5', c[0])} />
            <div className="flex-1 min-w-0"><p className="text-[14px] font-semibold text-ink">{t.title}</p>{t.body && <p className="text-meta text-muted mt-0.5">{t.body}</p>}
              {t.action && <Link to={t.action.to} className="mt-1 inline-block text-meta font-medium text-ever hover:underline">{t.action.label}</Link>}</div>
            <button aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="h-7 w-7 -mr-1 inline-flex items-center justify-center rounded-md text-muted hover:bg-canvas"><Icon name="x" size={14} /></button>
          </div>
        )
      })}
    </div>
  )
}

export function Stepper({ steps, current, onStep }: { steps: string[]; current: number; onStep?: (i: number) => void }) {
  return (
    <ol className="flex flex-col">
      {steps.map((s, i) => (
        <li key={s}>
          <button onClick={() => onStep?.(i)} aria-current={i === current ? 'step' : undefined} className={cx('group relative flex w-full items-center gap-3 h-10 pl-3 text-left text-[14px] transition-colors', i === current ? 'text-ink font-semibold' : i < current ? 'text-ink-2' : 'text-muted hover:text-ink')}>
            {i === current && <span className="absolute left-0 top-2 bottom-2 w-[3px] bg-ever" />}
            <span className={cx('flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[12px]', i < current ? 'bg-ever border-ever text-white' : i === current ? 'border-ever text-ever' : 'border-line-strong')}>{i < current ? <Icon name="check" size={12} /> : i + 1}</span>
            {s}
          </button>
        </li>
      ))}
    </ol>
  )
}

/* Charts — SVG with table fallbacks */
export function BarChart({ data, height = 160, label, unit = '' }: { data: { k: string; v: number; tone?: string }[]; height?: number; label: string; unit?: string }) {
  const max = Math.max(...data.map(d => d.v)) || 1
  return (
    <figure>
      <svg role="img" aria-label={label} viewBox={`0 0 ${data.length * 40} ${height}`} className="w-full" preserveAspectRatio="none" style={{ height }}>
        {[0.25, 0.5, 0.75, 1].map(f => <line key={f} x1="0" x2={data.length * 40} y1={height - height * f} y2={height - height * f} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {data.map((d, i) => { const h = (d.v / max) * (height - 8); return <g key={d.k}><rect x={i * 40 + 8} y={height - h} width="24" height={h} rx="2" fill={d.tone || 'var(--evergreen)'} className="transition-all duration-500"><title>{`${d.k}: ${d.v}${unit}`}</title></rect></g> })}
      </svg>
      <div aria-hidden className="mt-1.5 grid font-mono text-[10px] leading-none text-muted tnum" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>{data.map(d => <span key={d.k} className="truncate text-center">{d.k}</span>)}</div>
      <figcaption className="sr-only">{label}</figcaption>
      <details className="mt-2 text-meta text-muted"><summary className="cursor-pointer hover:text-ink">View as table</summary>
        <table className="mt-2 w-full text-left"><tbody>{data.map(d => <tr key={d.k} className="border-t border-line"><td className="py-1">{d.k}</td><td className="py-1 text-right font-mono tnum">{d.v}{unit}</td></tr>)}</tbody></table>
      </details>
    </figure>
  )
}
export function LineChart({ series, labels, height = 180, label }: { series: { name: string; values: number[]; color: string; dashed?: boolean }[]; labels: string[]; height?: number; label: string }) {
  const max = Math.max(...series.flatMap(s => s.values)) * 1.1
  const w = 600, step = w / (labels.length - 1)
  return (
    <figure>
      <svg role="img" aria-label={label} viewBox={`0 0 ${w} ${height + 20}`} className="w-full" style={{ height: height + 20 }} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75, 1].map(f => <line key={f} x1="0" x2={w} y1={height - height * f} y2={height - height * f} stroke="var(--line)" vectorEffect="non-scaling-stroke" />)}
        {series.map(s => <polyline key={s.name} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" points={s.values.map((v, i) => `${i * step},${height - (v / max) * height}`).join(' ')} />)}
        {series.map(s => s.values.map((v, i) => <rect key={s.name + i} x={i * step - 2.5} y={height - (v / max) * height - 2.5} width="5" height="5" fill={s.color}><title>{`${s.name} ${labels[i]}: ${v}`}</title></rect>))}
        {labels.map((l, i) => <text key={l} x={i * step} y={height + 16} fontSize="10" textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fill="var(--muted)" fontFamily="IBM Plex Mono">{l}</text>)}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-meta text-muted">{series.map(s => <span key={s.name} className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: s.color }} />{s.name}</span>)}</div>
    </figure>
  )
}
