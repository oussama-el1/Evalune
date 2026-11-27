import { useId } from 'react'
import { Dialog, Field, Textarea } from '@evalune/ui'
import type { QuestionPreview } from './question-draft'

export function QuestionPreviewDialog({ question, onClose }: {
  question: QuestionPreview
  onClose: () => void
}) {
  const answerGroup = useId()
  const points = question.points === null ? 'Points unavailable' : `${question.points} pt`

  return (
    <Dialog
      open
      onClose={onClose}
      title="Student preview"
      description={<span className="text-meta text-muted">{points} · Answers are for preview only.</span>}
      size="lg"
    >
      <p className="mt-2 text-body font-medium whitespace-pre-wrap wrap-anywhere">
        {question.text.trim() ? question.text : 'Untitled question'}
      </p>
      {question.type === 'short' ? (
        <div className="mt-4">
          <Field label="Your answer">
            <Textarea rows={4} />
          </Field>
        </div>
      ) : question.options.length === 0 ? (
        <p className="mt-4 text-meta text-muted">No options yet.</p>
      ) : (
        <fieldset className="mt-4 min-w-0 space-y-2">
          <legend className="sr-only">Answer options</legend>
          {question.options.map(({ id, text }, index) => {
            const empty = !text.trim()
            return (
              <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2">
                <input
                  type={question.type === 'qcm_single' ? 'radio' : 'checkbox'}
                  name={answerGroup}
                  aria-label={empty ? `Empty option ${index + 1}` : undefined}
                  className="size-4 shrink-0 accent-ever"
                />
                {empty ? (
                  <span className="text-muted italic">Empty option</span>
                ) : (
                  <span className="min-w-0 wrap-anywhere">{text}</span>
                )}
              </label>
            )
          })}
        </fieldset>
      )}
    </Dialog>
  )
}
