import type { QuestionType } from '@evalune/contracts'

/** Presentation-only projection. An authoritative student-safe API must supply this in US-24B. */
export type StudentQuestionView = {
  id: string
  type: QuestionType
  text: string
  points: number
  options: { id: string; text: string }[]
}

export type LocalAnswer = { selectedOptionIds: string[]; text: string }

export function StudentQuestion({ question, number, total, value, onChange }: {
  question: StudentQuestionView
  number: number
  total: number
  value: LocalAnswer
  onChange: (value: LocalAnswer) => void
}) {
  const kind = question.type === 'qcm_single' ? 'Single choice' : question.type === 'qcm_multiple' ? 'Multiple choice' : 'Short answer'
  return (
    <section aria-labelledby="student-question-title" className="max-w-[720px]">
      <p className="text-meta text-muted">Question {number} of {total} · {kind} · {question.points} {question.points === 1 ? 'pt' : 'pts'}</p>
      <h2 id="student-question-title" className="mt-5 text-[22px] font-semibold leading-[30px] text-ink">{question.text}</h2>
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
      <p className="mt-5 text-meta text-muted">This response is local to this page and has not been saved.</p>
    </section>
  )
}
