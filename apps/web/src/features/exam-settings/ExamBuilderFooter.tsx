import type { FormEvent } from 'react'
import type { ExamType } from '@evalune/contracts'
import { Button, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { adjacentExamStep, examStepPath, type ExamEditorStep } from './exam-builder-steps'

export function examSaveIntent(event: FormEvent<HTMLFormElement>): 'draft' | 'next' {
  const submitter = (event.nativeEvent as SubmitEvent).submitter
  return submitter?.getAttribute('name') === 'save-intent' && submitter.getAttribute('value') === 'next' ? 'next' : 'draft'
}

export function ExamBuilderFooter({ examId, step, examType, saving, saveDisabled, nextDisabled }: {
  examId?: string
  step: ExamEditorStep
  examType?: ExamType
  saving: boolean
  saveDisabled?: boolean
  nextDisabled?: boolean
}) {
  const previous = examId && adjacentExamStep(step, -1, examType)
  const next = examId && adjacentExamStep(step, 1, examType)

  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
      {examId && previous && <LinkButton to={examStepPath(examId, previous)} icon="chevronL">Back</LinkButton>}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
        {saving && <span role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Saving draft…</span>}
        {step === 'basics' ? (
          <Button variant="primary" iconRight="chevronR" type="submit" disabled={saving || nextDisabled}>Continue</Button>
        ) : (
          <>
            <Button variant={next ? 'secondary' : 'primary'} type="submit" disabled={saving || saveDisabled}>
              {examId ? 'Save draft' : 'Create draft'}
            </Button>
            {next && (
              <Button variant="primary" iconRight="chevronR" type="submit" name="save-intent" value="next" disabled={saving || nextDisabled}>
                Save &amp; Next
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
