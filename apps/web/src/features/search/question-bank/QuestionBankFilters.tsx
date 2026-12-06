import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { QuestionType } from '@evalune/contracts'
import { Button, buttonClasses, cx, Icon, Input } from '@evalune/ui'
import {
  isQuestionBankDifficulty, isQuestionBankType, type QuestionBankQueryState,
} from './question-bank-query'
import { useQuestionTags } from './use-question-tags'

export const questionTypeLabels = {
  qcm_single: 'Single choice',
  qcm_multiple: 'Multiple choice',
  short: 'Short answer',
} satisfies Record<QuestionType, string>

const sortOptions = [
  { field: 'createdAt', direction: 'desc', label: 'Newest first' },
  { field: 'createdAt', direction: 'asc', label: 'Oldest first' },
  { field: 'updatedAt', direction: 'desc', label: 'Recently updated' },
  { field: 'updatedAt', direction: 'asc', label: 'Least recently updated' },
  { field: 'text', direction: 'asc', label: 'Question text A–Z' },
  { field: 'text', direction: 'desc', label: 'Question text Z–A' },
  { field: 'points', direction: 'desc', label: 'Highest points' },
  { field: 'points', direction: 'asc', label: 'Lowest points' },
] as const
const maxTags = 20
const selectClasses = 'h-8 min-w-0 max-w-full rounded-lg border border-line-strong bg-surface px-2 text-meta text-ink focus-visible:outline-2 focus-visible:outline-ever'

export type QuestionBankFilterChange =
  (current: QuestionBankQueryState) => Partial<Omit<QuestionBankQueryState, 'page'>>

export function QuestionBankFilters({ organizationId, query, search, onSearchChange, onChange }: {
  organizationId: string
  query: QuestionBankQueryState
  search: string
  onSearchChange: (value: string) => void
  onChange: (change: QuestionBankFilterChange) => void
}) {
  return (
    <section aria-label="Question bank filters" className="relative flex flex-wrap items-center gap-2 border-b border-line p-3">
      <div className="relative min-w-0 grow basis-full sm:basis-52">
        <Icon name="search" size={16} className="pointer-events-none absolute left-2.5 top-2 text-muted" />
        <Input
          type="search" className="h-8! pl-8" aria-label="Search question text"
          value={search} placeholder="Search question text" onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>
      <select className={selectClasses} aria-label="Question type" value={query.type ?? ''} onChange={(event) => {
        const value = event.target.value
        onChange(() => ({ type: isQuestionBankType(value) ? value : undefined }))
      }}>
        <option value="">All types</option>
        {Object.entries(questionTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <select className={selectClasses} aria-label="Difficulty" value={query.difficulty ?? ''} onChange={(event) => {
        const value = event.target.value
        onChange(() => ({ difficulty: isQuestionBankDifficulty(value) ? value : undefined }))
      }}>
        <option value="">All difficulties</option>
        <option value="easy">Easy</option>
        <option value="medium">Medium</option>
        <option value="hard">Hard</option>
      </select>
      <TagFilter organizationId={organizationId} tags={query.tags} onChange={onChange} />
      <select
        aria-label="Sort questions"
        className={selectClasses}
        value={`${query.sortBy}:${query.sortDir}`}
        onChange={(event) => {
          const option = sortOptions.find(({ field, direction }) => `${field}:${direction}` === event.target.value)
          if (option) onChange(() => ({ sortBy: option.field, sortDir: option.direction }))
        }}
      >
        {sortOptions.map(({ field, direction, label }) => (
          <option key={`${field}:${direction}`} value={`${field}:${direction}`}>{label}</option>
        ))}
      </select>
    </section>
  )
}

function TagFilter({ organizationId, tags, onChange }: {
  organizationId: string
  tags: readonly string[]
  onChange: (change: QuestionBankFilterChange) => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (!open) return
    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismissOutside)
    return () => document.removeEventListener('pointerdown', dismissOutside)
  }, [open])

  function close() {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      ref={root}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={tags.length ? `Tags, ${tags.length} active` : 'Tags'}
        className={cx(
          buttonClasses({ size: 'sm', variant: tags.length ? 'tertiary' : 'secondary' }),
          'focus-visible:outline-2 focus-visible:outline-ever',
          tags.length > 0 && 'bg-ever-100',
        )}
        onClick={() => {
          if (open) close()
          else setOpen(true)
        }}
      >
        Tags{tags.length > 0 && <span aria-hidden="true" className="rounded bg-surface px-1 tabular-nums">{tags.length}</span>}
        <Icon name="chevronD" size={14} />
      </button>
      <div
        id={id}
        hidden={!open}
        role="group"
        aria-label="Filter by tags"
        className="absolute inset-x-2 top-full z-20 mt-1 max-h-[min(24rem,65dvh)] overflow-y-auto rounded-lg border border-line-strong bg-surface p-2 shadow-lg sm:right-3 sm:left-auto sm:w-80"
      >
        {open && <TagsPanel organizationId={organizationId} tags={tags} onChange={onChange} onClose={close} />}
      </div>
    </div>
  )
}

function TagsPanel({ organizationId, tags, onChange, onClose }: {
  organizationId: string
  tags: readonly string[]
  onChange: (change: QuestionBankFilterChange) => void
  onClose: () => void
}) {
  const [entry, setEntry] = useState('')
  const [active, setActive] = useState<{ organizationId: string; tag: string } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const composing = useRef(false)
  const results = useRef<HTMLElement>(null)
  const listId = useId()
  const hintId = useId()
  const discovery = useQuestionTags(organizationId, entry)
  const atLimit = tags.length >= maxTags
  const options = discovery.items.map((tag, index) => {
    const selected = tags.includes(tag)
    const exact = Boolean(tag) && tag.trim() === tag
    return { tag, selected, exact, disabled: !exact || (atLimit && !selected), id: `${listId}-${index}` }
  })
  const enabled = options.filter(({ disabled }) => !disabled)
  const activeIndex = active?.organizationId === organizationId ? enabled.findIndex(({ tag }) => tag === active.tag) : -1
  const highlighted = enabled[activeIndex]
  const highlightedId = highlighted?.id
  const typedTag = entry.trim()
  const exactMatch = enabled.find(({ tag }) => tag === typedTag)

  useEffect(() => {
    if (highlightedId) document.getElementById(highlightedId)?.scrollIntoView?.({ block: 'nearest' })
  }, [highlightedId])

  function focusEntry() {
    form.current?.querySelector('input')?.focus()
  }

  function addTag(value: string) {
    onChange((current) => ({
      tags: current.tags.length < maxTags && !current.tags.includes(value) ? [...current.tags, value] : current.tags,
    }))
  }

  function removeTag(value: string) {
    onChange((current) => ({ tags: current.tags.filter((tag) => tag !== value) }))
  }

  function toggleOption(tag: string) {
    onChange((current) => ({
      tags: current.tags.includes(tag) ? current.tags.filter((value) => value !== tag)
        : current.tags.length < maxTags ? [...current.tags, tag] : current.tags,
    }))
    setActive({ organizationId, tag })
    focusEntry()
  }

  function addExactTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!typedTag || atLimit || composing.current) return
    addTag(typedTag)
    setEntry('')
    setActive(null)
    focusEntry()
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (composing.current || event.nativeEvent.isComposing) {
      if (event.key === 'Escape') event.stopPropagation()
      return
    }

    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!enabled.length || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        event.preventDefault()
        const forward = event.key === 'ArrowDown'
        const next = activeIndex < 0 ? (forward ? 0 : enabled.length - 1)
          : (activeIndex + (forward ? 1 : -1) + enabled.length) % enabled.length
        setActive({ organizationId, tag: enabled[next].tag })
        break
      }
      case 'Enter': {
        event.preventDefault()
        const option = highlighted ?? exactMatch
        if (option) toggleOption(option.tag)
        break
      }
      case 'Backspace': {
        const lastTag = tags.at(-1)
        if (entry === '' && lastTag !== undefined && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          event.preventDefault()
          removeTag(lastTag)
        }
        break
      }
    }
  }

  function changeDiscovery(action: () => void) {
    results.current?.focus({ preventScroll: true })
    action()
  }

  return (
    <>
      <form ref={form} onSubmit={addExactTag}>
        <div className="flex flex-wrap items-center gap-x-1 rounded-lg border border-line-strong bg-surface p-1 focus-within:border-ever focus-within:ring-2 focus-within:ring-ever/15">
          {tags.length > 0 && (
            <ul aria-label="Active tags" className="flex max-h-24 min-w-0 max-w-full flex-wrap gap-1 overflow-y-auto p-0.5">
              {tags.map((tag) => (
                <li key={tag} className="min-w-0 max-w-full">
                  <Button
                    variant="tertiary" size="sm" iconRight="x" aria-label={`Remove tag ${tag}`}
                    className="h-7! max-w-full bg-ever-100 px-2 focus-visible:outline-2 focus-visible:outline-ever"
                    onClick={() => {
                      focusEntry()
                      removeTag(tag)
                    }}
                  >
                    <span className="truncate" title={tag}>{tag}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex min-w-0 grow basis-36 items-center gap-1 px-1.5">
            <Icon name="search" size={15} className="shrink-0 text-muted" />
            <Input
              autoFocus
              role="combobox"
              aria-label="Search saved tags"
              aria-describedby={hintId}
              aria-autocomplete="list"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={highlightedId}
              value={entry}
              placeholder="Find or enter a tag…"
              className="h-8! min-w-0 border-0! bg-transparent! px-1.5 text-[14px] focus:ring-0!"
              onChange={(event) => {
                setEntry(event.target.value)
                setActive(null)
              }}
              onKeyDown={onInputKeyDown}
              onCompositionStart={() => { composing.current = true }}
              onCompositionEnd={() => { composing.current = false }}
            />
          </div>
        </div>
        <p id={hintId} className={atLimit ? 'mt-1 px-1 text-meta text-muted' : 'sr-only'}>
          {atLimit ? 'Up to 20 tags. Remove a tag to add another.' : 'Matches all added tags, with exact spelling and case.'}
        </p>
        <p aria-live="polite" aria-atomic="true" className="sr-only">
          {tags.length} {tags.length === 1 ? 'tag' : 'tags'} selected
        </p>
        {typedTag && (
          <Button
            type="submit" size="sm" variant="tertiary" icon="plus"
            className="mt-1 max-w-full focus-visible:outline-2 focus-visible:outline-ever"
            disabled={atLimit || tags.includes(typedTag)}
          >Use exact tag</Button>
        )}
      </form>
      <section
        ref={results}
        tabIndex={-1}
        aria-label="Saved tag suggestions"
        className="mt-1 space-y-1 rounded focus-visible:outline-2 focus-visible:outline-ever"
      >
        <ul
          id={listId}
          role="listbox"
          aria-label="Saved tags"
          aria-multiselectable="true"
          aria-busy={discovery.status === 'loading' || discovery.status === 'appending'}
          className="max-h-40 space-y-0.5 overflow-y-auto overscroll-contain"
        >
          {options.map(({ tag, selected, exact, disabled, id }) => (
            <li
              key={tag}
              id={id}
              role="option"
              aria-label={tag.trim() ? undefined : 'Blank saved tag'}
              aria-selected={selected}
              aria-disabled={disabled || undefined}
              aria-describedby={!exact ? `${id}-reason` : undefined}
              className={cx(
                'flex min-h-8 items-start gap-2 rounded-md px-2 py-1.5 text-[14px] leading-5',
                disabled ? 'text-muted' : 'cursor-pointer text-ink hover:bg-ever-50',
                id === highlightedId && 'bg-ever-100 outline-1 -outline-offset-1 outline-ever/30',
              )}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => { if (!disabled) toggleOption(tag) }}
            >
              <span aria-hidden="true" className={cx(
                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border',
                selected ? 'border-ever bg-ever text-surface' : 'border-line-strong',
              )}>
                {selected && <Icon name="check" size={12} />}
              </span>
              <span className="min-w-0">
                <span className="block whitespace-pre-wrap wrap-anywhere">{tag}</span>
                {!exact && <span id={`${id}-reason`} aria-hidden="true" className="block text-meta">Unavailable as an exact filter.</span>}
              </span>
            </li>
          ))}
        </ul>
        {discovery.status === 'loading' && <p role="status" className="px-2 py-1 text-meta text-muted">Loading saved tags…</p>}
        {discovery.status === 'appending' && <p role="status" className="px-2 py-1 text-meta text-muted">Loading more tags…</p>}
        {discovery.status === 'ready' && discovery.items.length === 0 && (
          <p role="status" className="px-2 py-1 text-meta text-muted">No saved tags found.</p>
        )}
        {discovery.hasMore && <Button size="sm" variant="tertiary" onClick={() => changeDiscovery(discovery.loadMore)}>Load more</Button>}
        {discovery.status === 'error' && (
          <div className="rounded-md bg-canvas px-2 py-1">
            <p role="alert" className="text-meta text-ink">
              {discovery.failure === 'invalid-continuation' ? 'This saved-tag list can no longer continue.'
                : discovery.failure === 'unavailable' ? 'Saved tags are unavailable for this organization.'
                : discovery.failure === 'malformed' ? 'The server returned an invalid saved-tag page.'
                : 'Couldn’t load saved tags.'}
            </p>
            {discovery.failure === 'invalid-continuation' ? (
              <Button size="sm" variant="tertiary" onClick={() => changeDiscovery(discovery.restart)}>Restart suggestions</Button>
            ) : <Button size="sm" variant="tertiary" onClick={() => changeDiscovery(discovery.retry)}>Retry</Button>}
          </div>
        )}
      </section>
      <div className="mt-1 flex justify-end gap-1 border-t border-line pt-1">
        {tags.length > 0 && (
          <Button variant="tertiary" size="sm" onClick={() => {
            focusEntry()
            onChange(() => ({ tags: [] }))
          }}>Clear tags</Button>
        )}
        <Button size="sm" onClick={onClose}>Done</Button>
      </div>
    </>
  )
}
