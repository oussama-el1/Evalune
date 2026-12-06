import { useLayoutEffect, useRef } from 'react'
import { getVisiblePages, type PageMeta, type QuestionBankSummary } from '@evalune/contracts'
import { Button, Checkbox, cx, EmptyState, Icon, Notice, Spinner } from '@evalune/ui'
import { questionTypeLabels, type QuestionBankFilterChange } from './QuestionBankFilters'
import { QuestionDifficultyBadge } from './QuestionDifficultyBadge'
import { QUESTION_BANK_MAX_PAGE_SIZE, type QuestionBankQueryState } from './question-bank-query'
import type { QuestionBankState } from './use-question-bank'

const heading = 'border-b border-line bg-surface-2 px-3 py-1.5 text-meta font-semibold text-muted'
const pageSizes = [10, 25, 50, QUESTION_BANK_MAX_PAGE_SIZE]
type ColumnSort = 'text' | 'points'
type Sort = Pick<QuestionBankQueryState, 'sortBy' | 'sortDir'>

type QuestionBankSelection = {
  proposed: ReadonlySet<string>
  pending: ReadonlySet<string>
  onChange: (id: string, checked: boolean) => void
}

export function QuestionBankResults({ state, query, onPage, onFilterChange, onRetry, onClearFilters, onCreate, onEdit, selection }: {
  state: QuestionBankState
  query: QuestionBankQueryState
  onPage: (page: number) => void
  onFilterChange: (change: QuestionBankFilterChange) => void
  onRetry: () => void
  onClearFilters: () => void
} & (
  | { onCreate: () => void; onEdit: (questionId: string) => void; selection?: never }
  | { selection: QuestionBankSelection; onCreate?: never; onEdit?: never }
)) {
  const region = useRef<HTMLDivElement>(null)
  const sortFocus = useRef<ColumnSort | null>(null)
  const ready = state.status === 'ready' ? state : null
  const loading = state.status === 'loading' || ready?.pageKind === 'out-of-range'
  const meta = !loading ? ready?.response.meta : undefined

  useLayoutEffect(() => {
    const field = sortFocus.current
    if (!field || loading) return
    sortFocus.current = null
    if (query.sortBy === field && document.activeElement === region.current) {
      region.current?.querySelector<HTMLButtonElement>(`[data-sort-field="${field}"]`)?.focus({ preventScroll: true })
    }
  }, [loading, query.sortBy, state])

  function withinResults(action: () => void) {
    region.current?.focus({ preventScroll: true })
    action()
  }

  function sortColumn(field: ColumnSort) {
    sortFocus.current = field
    withinResults(() => onFilterChange((current) => ({
      sortBy: field,
      sortDir: current.sortBy === field
        ? (current.sortDir === 'asc' ? 'desc' : 'asc')
        : (field === 'text' ? 'asc' : 'desc'),
    })))
  }

  return (
    <div ref={region} role="region" aria-label="Question bank results" tabIndex={-1} className="rounded-b-[10px] focus-visible:outline-2 focus-visible:outline-ever">
      {loading && (
        <p role="status" className="flex min-h-32 items-center justify-center gap-2 px-4 text-body text-muted">
          <Spinner /> Loading questions…
        </p>
      )}
      {state.status === 'error' && (
        <div className="p-4">
          <Notice
            tone="error"
            title={state.failure.kind === 'unavailable' || state.failure.kind === 'access'
              ? 'Question bank unavailable'
              : 'Couldn’t load questions'}
          >
            <p>{state.failure.kind === 'unavailable' || state.failure.kind === 'access'
              ? 'You may no longer have access to this organization’s question bank.'
              : state.failure.kind === 'malformed'
                ? 'The server returned an invalid question list.'
                : 'Try again. If the problem continues, check your connection.'}</p>
            <Button size="sm" className="mt-3" onClick={() => withinResults(onRetry)}>Retry</Button>
          </Notice>
        </div>
      )}
      {ready?.pageKind === 'inconsistent-empty' && (
        <div className="p-4">
          <Notice tone="warning" title="No questions on this page">
            <p>The server still reports matching questions. Reload this page to check for changes.</p>
            <Button size="sm" className="mt-3" onClick={() => withinResults(onRetry)}>Retry</Button>
          </Notice>
        </div>
      )}
      {ready?.pageKind === 'empty-bank' && (
        <EmptyState
          title="No questions yet"
          body="Create your first question to start building this organization’s question bank."
          action={onCreate && <Button variant="primary" icon="plus" onClick={onCreate}>New question</Button>}
        />
      )}
      {ready?.pageKind === 'no-matches' && (
        <EmptyState
          art="search" title="No questions match" body="Try a different search or clear the filters."
          action={<Button onClick={() => withinResults(onClearFilters)}>Clear filters</Button>}
        />
      )}
      {ready?.pageKind === 'results' && (
        selection
          ? <QuestionChoices items={ready.response.items} selection={selection} />
          : <QuestionTable items={ready.response.items} sort={query} onSort={sortColumn} onEdit={onEdit} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line px-3 py-2 text-meta text-muted">
        {meta && <QuestionPagination page={query.page} meta={meta} onPage={(next) => withinResults(() => onPage(next))} />}
        <PageSize size={query.pageSize} onChange={(pageSize) => onFilterChange(() => ({ pageSize }))} />
      </div>
    </div>
  )
}

function QuestionChoices({ items, selection }: { items: QuestionBankSummary[]; selection: QuestionBankSelection }) {
  return (
    <ul aria-label="Questions to add" className="divide-y divide-line">
      {items.map((item) => {
        const id = item.id.toLowerCase()
        const alreadyProposed = selection.proposed.has(id)
        const checked = alreadyProposed || selection.pending.has(id)
        return (
          <li key={id} className={cx('flex min-w-0 items-start gap-2 px-3 py-2.5', checked && 'bg-ever-50')}>
            <div className="min-w-0 flex-1">
              <Checkbox
                checked={checked}
                disabled={alreadyProposed}
                onChange={(value) => selection.onChange(id, value)}
                label={<span className="line-clamp-2 min-w-0 wrap-anywhere font-medium" title={item.text}>
                  {item.text.trim() ? item.text : 'Untitled question'}
                </span>}
              />
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 pl-7 text-meta text-muted">
                <span>{questionTypeLabels[item.type]} · {item.points} pt</span>
                {item.tags.length > 0 && <span className="line-clamp-1 wrap-anywhere">{item.tags.map((tag) => `#${tag}`).join(' ')}</span>}
                {alreadyProposed && <span className="font-medium text-ink-2">Already in proposal</span>}
              </div>
            </div>
            <QuestionDifficultyBadge difficulty={item.difficulty} />
          </li>
        )
      })}
    </ul>
  )
}

function QuestionTable({ items, sort, onSort, onEdit }: {
  items: QuestionBankSummary[]
  sort: Sort
  onSort: (field: ColumnSort) => void
  onEdit?: (questionId: string) => void
}) {
  return (
    <div tabIndex={0} role="region" aria-label="Scrollable question table" className="relative overflow-x-auto focus-visible:outline-2 focus-visible:outline-ever">
      <table className="w-full min-w-[45rem] table-fixed border-collapse text-left text-[14px]">
        <caption className="sr-only">Questions</caption>
        <colgroup>
          <col className="w-[37%]" />
          <col className="w-36" />
          <col />
          <col className="w-24" />
          <col className="w-22" />
        </colgroup>
        <thead>
          <tr>
            <SortHeader label="Question" field="text" sort={sort} onSort={onSort} />
            <th scope="col" className={heading}>Type</th>
            <th scope="col" className={heading}>Tags</th>
            <th scope="col" className={heading}>Difficulty</th>
            <SortHeader label="Points" field="points" sort={sort} onSort={onSort} />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {items.map((item) => (
            <tr key={item.id} className="cursor-pointer hover:bg-surface-2 focus-within:bg-surface-2"
              onClick={(event) => {
                if (event.target instanceof Element && event.target.closest('button')) return
                event.currentTarget.querySelector('button')?.focus({ preventScroll: true })
                onEdit?.(item.id)
              }}>
              <th scope="row" className="px-3 py-2 text-left font-medium text-ink">
                <button type="button" aria-haspopup="dialog" aria-label={`Edit question: ${item.text || 'Untitled question'}`}
                  onClick={() => onEdit?.(item.id)}
                  className="line-clamp-2 w-full whitespace-pre-wrap text-left leading-snug wrap-anywhere focus-visible:rounded focus-visible:outline-2 focus-visible:outline-ever"
                  title={item.text}>{item.text || 'Untitled question'}</button>
              </th>
              <td className="px-3 py-2 whitespace-nowrap text-ink-2">{questionTypeLabels[item.type]}</td>
              <td className="px-3 py-2 text-meta text-muted">
                {item.tags.length ? (
                  <ul className="flex flex-wrap gap-x-2 gap-y-1">
                    {item.tags.map((tag, index) => (
                      <li className="line-clamp-1 max-w-full rounded bg-canvas px-1.5 leading-5 wrap-anywhere" key={index} title={tag}>#{tag}</li>
                    ))}
                  </ul>
                ) : '—'}
              </td>
              <td className="px-3 py-2"><QuestionDifficultyBadge difficulty={item.difficulty} /></td>
              <td className="px-3 py-2 text-right font-mono tabular-nums text-ink-2">{item.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SortHeader({ label, field, sort, onSort }: {
  label: string
  field: ColumnSort
  sort: Sort
  onSort: (field: ColumnSort) => void
}) {
  const direction = sort.sortBy === field ? sort.sortDir : undefined
  return (
    <th
      scope="col"
      aria-sort={direction === undefined ? undefined : direction === 'asc' ? 'ascending' : 'descending'}
      className={cx(heading, field === 'points' && 'text-right')}
    >
      <button
        type="button"
        data-sort-field={field}
        onClick={() => onSort(field)}
        className={cx(
          'inline-flex min-h-7 items-center gap-1 rounded px-1 hover:bg-ever-50 hover:text-ever focus-visible:outline-2 focus-visible:outline-ever',
          direction && 'text-ever',
        )}
      >
        {label}
        <Icon name={direction === undefined ? 'sort' : direction === 'asc' ? 'chevronU' : 'chevronD'} size={14} />
      </button>
    </th>
  )
}

function PageSize({ size, onChange }: { size: number; onChange: (size: number) => void }) {
  const sizes = pageSizes.includes(size) ? pageSizes : [...pageSizes, size].sort((a, b) => a - b)
  return (
    <label className="ml-auto flex items-center gap-2">
      Questions per page
      <select
        value={size}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-8 rounded-lg border border-line-strong bg-surface px-1.5 text-ink focus-visible:outline-2 focus-visible:outline-ever"
      >
        {sizes.map((value) => <option key={value} value={value}>{value}</option>)}
      </select>
    </label>
  )
}

function QuestionPagination({ meta, page, onPage }: { meta: PageMeta; page: number; onPage: (page: number) => void }) {
  return (
    <nav aria-label="Question pagination" className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
      <p aria-live="polite" className="tabular-nums">
        Page {page.toLocaleString()} of {meta.pageCount.toLocaleString()} · {meta.total.toLocaleString()} {meta.total === 1 ? 'question' : 'questions'}
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <Button size="sm" variant="tertiary" aria-label="Previous page" icon="chevronL" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        {getVisiblePages(page, meta.pageCount).map((number, index) => number === '...' ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1">…</span>
        ) : (
          <Button
            key={number} size="sm" variant="tertiary" aria-label={`Page ${number}`}
            aria-current={number === page ? 'page' : undefined}
            className={number === page ? 'bg-ever-100 font-semibold text-ever' : undefined}
            onClick={() => { if (number !== page) onPage(number) }}
          >
            {number.toLocaleString()}
          </Button>
        ))}
        <Button size="sm" variant="tertiary" aria-label="Next page" icon="chevronR" disabled={page >= meta.pageCount} onClick={() => onPage(page + 1)} />
      </div>
    </nav>
  )
}
