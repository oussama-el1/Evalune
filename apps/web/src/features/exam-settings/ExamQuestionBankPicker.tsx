import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Button, Dialog } from '@evalune/ui'
import { QuestionBankFilters, type QuestionBankFilterChange } from '@/features/search/question-bank/QuestionBankFilters'
import { QuestionBankResults } from '@/features/search/question-bank/QuestionBankResults'
import { normalizeQuestionBankQuery, updateQuestionBankQuery } from '@/features/search/question-bank/question-bank-query'
import { useQuestionBank } from '@/features/search/question-bank/use-question-bank'

const defaultQuery = normalizeQuestionBankQuery()
const emptyChoices: ReadonlySet<string> = new Set()

export function ExamQuestionBankPicker({
  open, organizationId, organizationName, scopeFeedback, proposedIds, onClose, onAppend,
}: {
  open: boolean
  organizationId?: string
  organizationName: string
  scopeFeedback: ReactNode
  proposedIds: readonly string[]
  onClose: () => void
  onAppend: (ids: readonly string[]) => void
}) {
  const [query, setQuery] = useState(defaultQuery)
  const [searchDraft, setSearchDraft] = useState<string | null>(null)
  const [pending, setPending] = useState(emptyChoices)
  const { state, retry } = useQuestionBank(open ? organizationId : undefined, query)
  const proposed = new Set(proposedIds.map((id) => id.toLowerCase()))
  const additions = [...pending].filter((id) => !proposed.has(id))
  const accessLost = state.status === 'error' && (state.failure.kind === 'access' || state.failure.kind === 'unavailable')
  const canAppend = Boolean(open && organizationId && state.status === 'ready' && state.pageKind !== 'out-of-range' && additions.length)

  useLayoutEffect(() => {
    if (open) return
    setQuery(defaultQuery)
    setSearchDraft(null)
    setPending(emptyChoices)
  }, [open])

  useEffect(() => {
    if (!open || !organizationId || searchDraft === null) return
    const timer = setTimeout(() => {
      setQuery((current) => updateQuestionBankQuery(current, { q: searchDraft }))
    }, 300)
    return () => clearTimeout(timer)
  }, [open, organizationId, searchDraft])

  const lastPage = state.status === 'ready' && state.pageKind === 'out-of-range' ? state.response.meta.pageCount : null
  useEffect(() => {
    if (lastPage === null) return
    setQuery((current) => current === query && current.page > lastPage ? { ...current, page: lastPage } : current)
  }, [lastPage, query])

  useEffect(() => {
    if (accessLost) setPending(emptyChoices)
  }, [accessLost])

  function changeFilters(change: QuestionBankFilterChange) {
    setSearchDraft(null)
    setQuery((current) => updateQuestionBankQuery(current, change(current)))
  }

  function toggle(id: string, checked: boolean) {
    if (proposed.has(id)) return
    setPending((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <Dialog
      open={open}
      size="lg"
      title="Add from Question Bank"
      description={`Browse your questions in ${organizationName}. Use Save draft or Save & Next to save additions to the exam.`}
      onClose={onClose}
      footer={
        <>
          <p role="status" className="mr-auto text-meta text-muted">{additions.length} selected</p>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!canAppend} onClick={() => {
            if (canAppend) onAppend(additions)
          }}>Add selected questions</Button>
        </>
      }
    >
      {organizationId ? (
        <div className="max-h-[min(58dvh,34rem)] min-w-0 overflow-y-auto rounded-lg border border-line">
          <QuestionBankFilters organizationId={organizationId} query={query} search={searchDraft ?? query.q ?? ''}
            onSearchChange={setSearchDraft} onChange={changeFilters} />
          <QuestionBankResults state={state} query={query} onFilterChange={changeFilters} onRetry={retry}
            selection={{ proposed, pending, onChange: toggle }}
            onPage={(page) => {
              setSearchDraft(null)
              setQuery((current) => ({ ...current, page }))
            }}
            onClearFilters={() => {
              setSearchDraft(null)
              setQuery(({ sortBy, sortDir, pageSize }) => normalizeQuestionBankQuery({ sortBy, sortDir, pageSize }))
            }} />
        </div>
      ) : scopeFeedback}
    </Dialog>
  )
}
