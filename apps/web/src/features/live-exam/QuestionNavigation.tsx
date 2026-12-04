import { useEffect, useState } from 'react'
import { Button } from '@evalune/ui'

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

export function QuestionNavigation({ ids, currentId, onSelect, onPrevious, onNext }: {
  ids: readonly string[]
  currentId: string | null
  onSelect: (id: string) => void
  onPrevious: () => void
  onNext: () => void
}) {
  const index = currentId === null ? -1 : ids.indexOf(currentId)
  return (
    <>
      <div className="mt-5 flex justify-between gap-3">
        <Button onClick={onPrevious} disabled={index <= 0}>Previous</Button>
        <Button onClick={onNext} disabled={index < 0 || index >= ids.length - 1}>Next</Button>
      </div>
      <nav aria-label="Questions" className="rounded-xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Questions</h2>
        {ids.length === 0 ? <p className="mt-3 text-meta text-muted">Questions unavailable.</p> : (
          <ol className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5">
            {ids.map((id, position) => <li key={id}>
              <button type="button" aria-label={`Question ${position + 1}`} aria-current={id === currentId ? 'step' : undefined}
                onClick={() => onSelect(id)} className={`size-9 rounded-md border text-meta focus-visible:outline-2 focus-visible:outline-ever ${id === currentId ? 'border-ever bg-ever text-white' : 'border-line-strong hover:border-ever'}`}>
                {position + 1}
              </button>
            </li>)}
          </ol>
        )}
      </nav>
    </>
  )
}
