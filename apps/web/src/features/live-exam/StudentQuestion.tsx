import { useState } from 'react'
import { Button, Icon, Spinner, cx } from '@evalune/ui'
import type { QuestionType } from '@evalune/contracts'
import type { AnswerSaveStatus } from './answer-autosave'

/** Presentation data projected from the student-safe frozen assignment. */
export type StudentQuestionView = {
  id: string
  type: QuestionType
  text: string
  imageUrl?: string | null
  points: number
  options: { id: string; text: string }[]
}

export type LocalAnswer = { selectedOptionIds: string[]; text: string }

export function StudentQuestion({ question, number, total, value, onChange, flagged, onToggleFlag,
  saveStatus, onRetrySave, onResolveSave, onRefreshImage, refreshingImage, imageRevision }: {
  question: StudentQuestionView
  number: number
  total: number
  value: LocalAnswer
  onChange: (value: LocalAnswer) => void
  flagged: boolean
  onToggleFlag: () => void
  saveStatus: AnswerSaveStatus
  onRetrySave: () => void
  onResolveSave: (choice: 'keep-local' | 'use-saved') => void
  onRefreshImage?: () => void
  refreshingImage?: boolean
  imageRevision?: number
}) {
  const kind = question.type === 'qcm_single' ? 'Single choice' : question.type === 'qcm_multiple' ? 'Multiple choice' : 'Short answer'
  // Nothing was ever saved for this question: no status to show yet.
  const neverSaved = saveStatus.state === 'saved' && !saveStatus.savedAt
  return (
    <section aria-labelledby="student-question-title" className="max-w-[720px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-muted">Question <span className="font-mono">{number}</span> of <span className="font-mono">{total}</span> · {kind} · {question.points} {question.points === 1 ? 'pt' : 'pts'}</p>
        <Button size="sm" variant={flagged ? 'secondary' : 'tertiary'} icon="flag" aria-pressed={flagged} onClick={onToggleFlag}>
          {flagged ? 'Flagged for review' : 'Flag for review'}
        </Button>
      </div>
      <h2 id="student-question-title" className="mt-4 text-[21px] leading-snug font-medium text-ink">{question.text}</h2>
      {question.type === 'qcm_multiple' && <p className="mt-2 text-meta text-muted">Select all that apply.</p>}
      {question.imageUrl && (
        <QuestionImage key={`${question.imageUrl}:${imageRevision ?? 0}`} url={question.imageUrl} refresh={onRefreshImage} refreshing={refreshingImage} />
      )}
      {question.type === 'short' ? (
        <div className="mt-6">
          <textarea aria-label="Your answer" placeholder="Write your answer" rows={8}
            className="w-full rounded-lg border border-line bg-surface p-4 text-[16px] leading-relaxed"
            value={value.text} onChange={(event) => onChange({ ...value, text: event.target.value })} />
          <p className="mt-1 text-right text-meta text-muted tabular-nums">
            {value.text.trim() ? value.text.trim().split(/\s+/).length : 0} words
          </p>
        </div>
      ) : (
        <fieldset className="mt-6 space-y-2">
          <legend className="sr-only">{kind} options</legend>
          {question.options.map((option, index) => {
            const checked = value.selectedOptionIds.includes(option.id)
            const single = question.type === 'qcm_single'
            return (
              <label key={option.id} className={cx(
                'flex min-h-14 cursor-pointer items-center gap-4 rounded-lg border px-4 py-2 text-[16px] transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ever',
                checked ? 'border-ever bg-ever-50' : 'border-line bg-surface hover:border-line-strong',
              )}>
                <input type={single ? 'radio' : 'checkbox'} name={`question-${question.id}`} checked={checked}
                  onChange={() => onChange({
                    ...value,
                    selectedOptionIds: single ? [option.id] : checked
                      ? value.selectedOptionIds.filter((id) => id !== option.id)
                      : [...value.selectedOptionIds, option.id],
                  })} className="sr-only" />
                <span aria-hidden="true" className={cx('flex size-5 shrink-0 items-center justify-center border-2',
                  single ? 'rounded-full' : 'rounded-[4px]',
                  checked ? 'border-ever bg-ever text-white' : 'border-line-strong')}>
                  {checked && (single ? <span className="size-2 rounded-full bg-white" /> : <Icon name="check" size={12} />)}
                </span>
                <span aria-hidden="true" className="w-4 shrink-0 font-mono text-meta text-muted">{String.fromCharCode(65 + index)}</span>
                <span>{option.text}</span>
              </label>
            )
          })}
        </fieldset>
      )}
      {question.type === 'qcm_single' && value.selectedOptionIds.length > 0 && (
        <Button size="sm" variant="tertiary" className="mt-2" onClick={() => onChange({ ...value, selectedOptionIds: [] })}>
          Clear answer
        </Button>
      )}
      <p role="status" aria-live="polite" className={cx('mt-5 flex items-center gap-2 text-meta',
        neverSaved && 'invisible',
        saveStatus.state === 'saved' ? 'text-leaf' :
          ['unable', 'reconcile', 'invalid'].includes(saveStatus.state) ? 'text-oxide' : 'text-muted')}>
        {saveStatus.state === 'saving' ? <Spinner /> : <Icon name={saveStatus.state === 'saved' ? 'check' :
          ['unable', 'reconcile', 'invalid'].includes(saveStatus.state) ? 'alert' : 'clock'} size={14} />}
        <span>{saveStatus.state === 'unsaved' ? 'Your changes have not been saved.' : saveStatus.message}</span>
        {saveStatus.retry && <Button size="sm" variant="tertiary" onClick={onRetrySave}>
          {saveStatus.state === 'reconcile' ? 'Check saved answer' : 'Retry save'}
        </Button>}
      </p>
      {saveStatus.state === 'reconcile' && <div className="mt-2 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => onResolveSave('keep-local')}>Save my current answer</Button>
        <Button size="sm" variant="tertiary" onClick={() => onResolveSave('use-saved')}>Use saved answer</Button>
      </div>}
    </section>
  )
}

function QuestionImage({ url, refresh, refreshing }: { url: string; refresh?: () => void; refreshing?: boolean }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'error'>('loading')
  // The committed API issues same-origin signed file-content URLs only.
  const authorized = /^\/api\/v1\/files\/[\w-]+\/content\?exp=\d+&sig=[\w-]+$/.test(url)
  if (!authorized || state === 'error') return (
    <div className="mt-4 flex items-center gap-3 text-meta text-muted" role="status">
      Question image unavailable.
      {refresh && <Button size="sm" loading={refreshing} onClick={refresh}>Refresh image</Button>}
    </div>
  )
  return (
    <div className="mt-4">
      {state === 'loading' && <div role="status" className="flex gap-2 text-meta text-muted"><Spinner /> Loading question image…</div>}
      <img src={url} alt="Image accompanying this question" className="max-h-96 max-w-full rounded-lg object-contain"
        onLoad={() => setState('loaded')} onError={() => setState('error')} />
    </div>
  )
}
