import { useEffect, useState } from 'react'
import { Icon, cx } from '@evalune/ui'

export function useQuestionNavigation(ids: readonly string[]) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  useEffect(() => { setSelectedId((current) => current && ids.includes(current) ? current : ids[0] ?? null) }, [ids])
  const index = selectedId === null ? -1 : ids.indexOf(selectedId)
  const validIndex = index < 0 && ids.length > 0 ? 0 : index
  const currentId = validIndex < 0 ? null : ids[validIndex] ?? null
  const select = (id: string) => { if (ids.includes(id)) setSelectedId(id) }
  const previous = () => { if (validIndex > 0) setSelectedId(ids[validIndex - 1] ?? null) }
  const next = () => { if (validIndex >= 0 && validIndex < ids.length - 1) setSelectedId(ids[validIndex + 1] ?? null) }
  return { currentId, index: validIndex, select, previous, next }
}

export function QuestionNavigation({ ids, currentId, onSelect, isAnswered, flaggedIds }: {
  ids: readonly string[]
  currentId: string | null
  onSelect: (id: string) => void
  isAnswered: (id: string) => boolean
  flaggedIds: ReadonlySet<string>
}) {
  return (
    <nav aria-label="Question navigator" className="rounded-xl border border-line bg-surface p-4">
      <h2 className="text-meta font-medium">Questions</h2>
      <ol className="mt-3 grid grid-cols-6 gap-1.5">
        {ids.map((id, position) => {
          const answered = isAnswered(id)
          const flagged = flaggedIds.has(id)
          return <li key={id}>
            <button type="button" aria-label={`Question ${position + 1}, ${answered ? 'answered' : 'unanswered'}${flagged ? ', flagged' : ''}`}
              aria-current={id === currentId ? 'step' : undefined} onClick={() => onSelect(id)}
              className={cx('relative h-9 w-full rounded-md border font-mono text-[12px]',
                answered ? 'bg-ever text-white' : 'bg-surface text-ink',
                id === currentId ? 'border-ink ring-1 ring-ink' : answered ? 'border-ever' : 'border-line')}>
              {position + 1}
              {flagged && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-signal" />}
            </button>
          </li>
        })}
      </ol>
      <ul className="mt-4 space-y-1 text-[12px] text-muted">
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm bg-ever" />Answered</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-sm border border-line" />Not answered</li>
        <li className="flex items-center gap-2"><span aria-hidden="true" className="size-2.5 rounded-full bg-signal" />Flagged</li>
      </ul>
      <div className="mt-4 space-y-1 border-t border-line pt-3 text-[12px] text-muted">
        {/* List only requirements enforced by the current exam session. */}
        <p className="flex items-center gap-1.5"><Icon name="fullscreen" size={13} />Fullscreen required</p>
      </div>
    </nav>
  )
}
