import { useState } from 'react'
import { Button, Spinner } from '@evalune/ui'
import type { QuestionType } from '@evalune/contracts'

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

export function StudentQuestion({ question, number, total, value, onChange, unsaved = true, onRefreshImage, refreshingImage, imageRevision }: {
  question: StudentQuestionView
  number: number
  total: number
  value: LocalAnswer
  onChange: (value: LocalAnswer) => void
  unsaved?: boolean
  onRefreshImage?: () => void
  refreshingImage?: boolean
  imageRevision?: number
}) {
  const kind = question.type === 'qcm_single' ? 'Single choice' : question.type === 'qcm_multiple' ? 'Multiple choice' : 'Short answer'
  return (
    <section aria-labelledby="student-question-title" className="max-w-[720px]">
      <p className="text-meta text-muted">Question {number} of {total} · {kind} · {question.points} {question.points === 1 ? 'pt' : 'pts'}</p>
      <h2 id="student-question-title" className="mt-5 text-[22px] font-semibold leading-[30px] text-ink">{question.text}</h2>
      {question.imageUrl && (
        <QuestionImage key={`${question.imageUrl}:${imageRevision ?? 0}`} url={question.imageUrl} refresh={onRefreshImage} refreshing={refreshingImage} />
      )}
      {question.type === 'short' ? (
        <label className="mt-8 block text-[14px] text-ink-2">
          Your answer
          <textarea className="mt-2 min-h-40 w-full rounded-lg border border-line-strong p-3 outline-ever" value={value.text}
            onChange={(event) => onChange({ ...value, text: event.target.value })} />
        </label>
      ) : (
        <fieldset className="mt-8 space-y-3">
          <legend className="sr-only">{kind} options</legend>
          {question.options.map((option, index) => {
            const checked = value.selectedOptionIds.includes(option.id)
            return (
              <label key={option.id} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-line-strong p-3 hover:border-ever">
                <input type={question.type === 'qcm_single' ? 'radio' : 'checkbox'} name={`question-${question.id}`}
                  checked={checked} onChange={() => onChange({ ...value, selectedOptionIds: question.type === 'qcm_single'
                    ? [option.id] : checked ? value.selectedOptionIds.filter((id) => id !== option.id)
                      : [...value.selectedOptionIds, option.id] })} className="size-5 accent-ever" />
                <span aria-hidden="true" className="font-mono text-meta text-muted">{String.fromCharCode(65 + index)}</span>
                <span>{option.text}</span>
              </label>
            )
          })}
        </fieldset>
      )}
      {unsaved && <p className="mt-5 text-meta text-muted">Your changes have not been saved.</p>}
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
