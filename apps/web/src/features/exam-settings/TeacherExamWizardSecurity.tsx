import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button, Field, Icon, Input, Notice, Panel, Radio, Spinner, cx } from '@evalune/ui'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError, getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import {
  getIntegrityPolicy, isViolationThreshold, maxStoredViolationThreshold, sameIntegrityPolicy, updateIntegrityPolicy,
  type IntegrityPolicyValues,
} from './api'
import { classifyDraftSaveFailure, type DraftSaveFailure } from './draft-exam-api'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { ExamBuilderLayout, ExamHydrationFeedback } from './ExamBuilderLayout'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { PersistedExamEditor } from './exam-hydration'

const presets = [
  { securityLevel: 'standard', label: 'Standard', description: 'Suggests Warn only', violationRule: 'warn_only', violationThreshold: null },
  { securityLevel: 'strict', label: 'Strict', description: 'Suggests lock after 3 violations', violationRule: 'lock_after', violationThreshold: 3 },
  { securityLevel: 'maximum', label: 'Maximum', description: 'Suggests lock after 1 violation', violationRule: 'lock_after', violationThreshold: 1 },
] as const

const rules = {
  warn_only: 'Warn only',
  lock_after: 'Lock after a threshold',
  auto_submit_after: 'Auto-submit after a threshold',
} as const

type PolicyDraft = Omit<IntegrityPolicyValues, 'violationThreshold'> & { violationThreshold: string }
type Submission = { draft: PolicyDraft; values: IntegrityPolicyValues }
type Editor = {
  saved: IntegrityPolicyValues
  draft: PolicyDraft
  failure?: DraftSaveFailure<Submission>
  review?: IntegrityPolicyValues
}
type PolicyRead = { status: 'loading' | 'ready' } | { status: 'error'; message: string }
type SecurityProps = { examId: string; hydration: PersistedExamEditor }
type AuthenticationGeneration = ReturnType<typeof getAuthenticationGeneration>

function draftFromPolicy({ securityLevel, violationRule, violationThreshold }: IntegrityPolicyValues): PolicyDraft {
  return { securityLevel, violationRule, violationThreshold: violationThreshold?.toString() ?? '' }
}

function normalizePolicy(draft: PolicyDraft): IntegrityPolicyValues | null {
  if (draft.violationRule === 'warn_only') return { ...draft, violationThreshold: null }
  const threshold = Number(draft.violationThreshold)
  if (!/^\d+$/.test(draft.violationThreshold) || !isViolationThreshold(threshold)) return null
  return { ...draft, violationThreshold: threshold }
}

function describePolicy(policy: IntegrityPolicyValues | PolicyDraft) {
  const level = presets.find(({ securityLevel }) => securityLevel === policy.securityLevel)?.label
  const threshold = policy.violationRule === 'warn_only' ? '' : ` · ${policy.violationThreshold || 'Threshold required'}`
  return `${level} · ${rules[policy.violationRule]}${threshold}`
}

export function TeacherExamWizardSecurity({ examId, hydration }: SecurityProps) {
  const { state } = useSession()
  const generation = getAuthenticationGeneration()
  const userId = state.status === 'signed-in' ? state.session.user.id : null
  const scope = `${generation.id}:${userId}`
  const [boundScope, setBoundScope] = useState(scope)
  const { retry } = hydration

  useEffect(() => {
    if (scope === boundScope) return
    retry()
    setBoundScope(scope)
  }, [scope, boundScope, retry])

  return <SecurityEditor key={scope} examId={examId} hydration={hydration} generation={generation}
    scopeReady={scope === boundScope && userId !== null && !generation.ended} />
}

function SecurityEditor({ examId, hydration, scopeReady, generation }: SecurityProps & {
  scopeReady: boolean
  generation: AuthenticationGeneration
}) {
  const toast = useToast()
  const ruleGroup = useId()
  const [editor, setEditor] = useState<Editor | null>(null)
  const [read, setRead] = useState<PolicyRead>({ status: 'loading' })
  const [readAttempt, setReadAttempt] = useState(0)
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const exam = scopeReady && hydration.state.status === 'ready' ? hydration.state.snapshot.exam : null
  const policyExamId = exam?.id
  const normalized = editor && normalizePolicy(editor.draft)
  const dirty = Boolean(editor && (!normalized || !sameIntegrityPolicy(editor.saved, normalized)))
  const failure = editor?.failure
  const uncertain = failure?.kind === 'uncertain'
  const conflict = failure?.kind === 'conflict'
  const locked = failure?.kind === 'locked'
  const navigation = useExamEditorNavigation({
    examId, step: 'security', examType: exam?.type, protect: dirty || saving || Boolean(uncertain || editor?.review), pending,
  })
  const saveBlocked = !exam || read.status !== 'ready' || Boolean(locked || uncertain || conflict || editor?.review || navigation.waiting)

  useEffect(() => {
    if (!policyExamId) return
    const controller = new AbortController()
    const currentRequest = () => !controller.signal.aborted && generation === getAuthenticationGeneration()
    setRead({ status: 'loading' })

    async function load(id: string) {
      try {
        const observed = await getIntegrityPolicy(id, controller.signal)
        if (!currentRequest()) return
        setEditor((current) => {
          const previousFailure = current?.failure
          if (current && (previousFailure?.kind === 'uncertain' || previousFailure?.kind === 'conflict')) {
            const expected = previousFailure.kind === 'uncertain' ? previousFailure.submitted.values : current.saved
            if (!sameIntegrityPolicy(observed, expected)) return { ...current, review: observed }
            return { saved: observed, draft: current.draft }
          }
          return { saved: observed, draft: current?.draft ?? draftFromPolicy(observed) }
        })
        setRead({ status: 'ready' })
      } catch (error) {
        if (!currentRequest()) return
        setRead({ status: 'error', message: error instanceof ApiError ? error.message : 'The server returned an invalid security policy.' })
      }
    }

    queueMicrotask(() => { if (currentRequest()) void load(policyExamId) })
    return () => controller.abort()
  }, [generation, policyExamId, readAttempt])

  function checkPolicy() {
    if (pending.current || navigation.waiting || read.status === 'loading') return
    setRead({ status: 'loading' })
    if (conflict) hydration.retry()
    setReadAttempt((attempt) => attempt + 1)
  }

  function resolveReview(useSaved: boolean) {
    if (!exam || read.status !== 'ready' || navigation.acceptedLeave.current) return
    setEditor((current) => current?.review ? {
      saved: current.review,
      draft: useSaved ? draftFromPolicy(current.review) : current.draft,
    } : current)
    setAttempted(false)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const intent = examSaveIntent(event)
    if (!exam || !editor || saveBlocked || pending.current || navigation.acceptedLeave.current ||
      generation !== getAuthenticationGeneration()) return
    setAttempted(true)
    if (!normalized) return
    if (!dirty) {
      if (intent === 'next') navigation.requestAdvance('clean')
      return
    }

    const submitted = { draft: editor.draft, values: normalized }
    const currentRequest = () => navigation.mounted.current && !navigation.acceptedLeave.current &&
      generation === getAuthenticationGeneration()
    pending.current = true
    setSaving(true)
    try {
      const confirmed = await updateIntegrityPolicy(exam.id, submitted.values)
      if (!currentRequest()) return
      // The acknowledgment matches the submitted values. Replacing only the baseline preserves
      // newer edits, including the current rule and its threshold as a pair.
      setEditor((current) => current && { saved: confirmed, draft: current.draft })
      setAttempted(false)
      toast.show({ tone: 'success', title: 'Security policy saved' })
      if (intent === 'next') navigation.requestAdvance('saved')
    } catch (error) {
      if (!currentRequest()) return
      const nextFailure = error instanceof ApiError && error.status === 401
        ? { kind: 'locked' as const, message: error.message, fieldErrors: {}, submitted }
        : classifyDraftSaveFailure(error, submitted)
      setEditor((current) => current && { ...current, failure: nextFailure })
    } finally {
      pending.current = false
      if (navigation.mounted.current) setSaving(false)
      navigation.finishWrite()
    }
  }

  const { draft } = editor ?? {}
  function changeDraft(update: (draft: PolicyDraft) => PolicyDraft) {
    setEditor((current) => current && { ...current, draft: update(current.draft) })
  }

  const changedRule = draft?.violationRule !== failure?.submitted.draft.violationRule
  const levelErrors = draft?.securityLevel === failure?.submitted.draft.securityLevel ? failure?.fieldErrors.securityLevel : undefined
  const ruleErrors = !changedRule ? failure?.fieldErrors.violationRule : undefined
  const thresholdErrors = attempted && !normalized
    ? [`Enter a whole number from 1 to ${maxStoredViolationThreshold.toLocaleString('en-US')}.`]
    : !changedRule && draft?.violationThreshold === failure?.submitted.draft.violationThreshold
      ? failure?.fieldErrors.violationThreshold : undefined
  const fields = failure?.fieldErrors ?? {}
  const genericFailure = failure && !uncertain && (Object.keys(fields).length === 0 ||
    Object.keys(fields).some((key) => !draft || !Object.hasOwn(draft, key)))
  const formDisabled = !exam || read.status !== 'ready' || Boolean(locked || navigation.waiting)
  const retryAction = exam && !saving && !navigation.waiting
    ? <Button onClick={checkPolicy}>Check saved policy</Button> : undefined

  return (
    <ExamBuilderLayout examId={examId} step="security" saved={exam} title={exam?.title ?? 'Security'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state} retry={hydration.retry} hasSaved={Boolean(editor)} />
        {exam && read.status === 'loading' &&
          <p role="status" className="flex items-center gap-2 text-meta text-muted"><Spinner /> Loading security policy…</p>}
        {read.status === 'error' && <Notice tone="error" title="Could not load security policy" action={retryAction}>
          {read.message}
        </Notice>}
        {uncertain && !editor?.review && <Notice tone="warning" title="Security save outcome unknown"
          action={read.status === 'ready' ? retryAction : undefined}>
          The request may have saved your changes. Check the saved policy before trying again.
        </Notice>}
        {genericFailure && !editor?.review && <Notice tone="error" title={locked ? 'Policy is read-only' : 'Could not save security policy'}
          action={conflict && read.status === 'ready' ? retryAction : undefined}>
          {failure.message}
        </Notice>}
        {editor?.review && <Panel title="Review security policy">
          <p className="text-body">The saved policy differs from the expected values. Review both policies before another save.</p>
          {uncertain && <p className="mt-1 text-meta text-muted">The earlier request may still finish.</p>}
          <dl className="mt-3 space-y-2 text-body">
            <div><dt className="font-semibold">Saved policy</dt><dd>{describePolicy(editor.review)}</dd></div>
            <div><dt className="font-semibold">Your proposed policy</dt><dd>{describePolicy(editor.draft)}</dd></div>
            {uncertain && <div><dt className="font-semibold">Last submitted policy</dt><dd>{describePolicy(failure.submitted.values)}</dd></div>}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button disabled={formDisabled} onClick={() => resolveReview(true)}>Use saved policy</Button>
            <Button disabled={formDisabled} onClick={() => resolveReview(false)}>Keep proposed policy</Button>
          </div>
        </Panel>}
        {draft && (
          <form noValidate onSubmit={(event) => void save(event)} className="space-y-6">
            <Notice title="Draft security configuration">Save these settings to configure this draft. Enforcement during student attempts is pending.</Notice>
            <fieldset disabled={formDisabled} className="min-w-0 space-y-2"
              aria-invalid={levelErrors?.length ? true : undefined}
              aria-describedby={levelErrors?.length ? `${ruleGroup}-level-error` : undefined}>
              <legend className="mb-2 text-card font-semibold">Security level</legend>
              <div className="grid gap-3 md:grid-cols-3">
                {presets.map(({ label, description, ...preset }) => (
                  <button key={preset.securityLevel} type="button" aria-pressed={draft.securityLevel === preset.securityLevel}
                    onClick={() => changeDraft(() => draftFromPolicy(preset))}
                    className={cx('rounded-lg border bg-surface p-4 text-left focus-visible:outline-2 focus-visible:outline-ever',
                      draft.securityLevel === preset.securityLevel ? 'border-ever ring-1 ring-ever' : 'border-line enabled:hover:border-ever')}>
                    <span className="flex items-center justify-between gap-2 text-card font-semibold">
                      {label}
                      {draft.securityLevel === preset.securityLevel && <Icon name="check" size={16} className="text-ever" />}
                    </span>
                    <span className="mt-1 block text-meta text-muted">{description}</span>
                  </button>
                ))}
              </div>
              {levelErrors && <p id={`${ruleGroup}-level-error`} role="alert" className="text-meta text-oxide">{levelErrors.join(' ')}</p>}
            </fieldset>
            <Panel title="When a rule is broken">
              <fieldset disabled={formDisabled} className="grid min-w-0 gap-4 sm:grid-cols-2"
                aria-invalid={ruleErrors?.length ? true : undefined}
                aria-describedby={ruleErrors?.length ? `${ruleGroup}-rule-error` : undefined}>
                <legend className="sr-only">Violation rule</legend>
                <div className="space-y-2">
                  {(Object.keys(rules) as (keyof typeof rules)[]).map((rule) => (
                    <Radio key={rule} name={ruleGroup} checked={draft.violationRule === rule} label={rules[rule]}
                      onChange={() => changeDraft((current) => ({
                        ...current, violationRule: rule,
                        violationThreshold: rule === 'warn_only' ? '' : current.violationRule === 'warn_only' ? '3' : current.violationThreshold,
                      }))} />
                  ))}
                  {ruleErrors && <p id={`${ruleGroup}-rule-error`} role="alert" className="text-meta text-oxide">{ruleErrors.join(' ')}</p>}
                  {draft.violationRule === 'warn_only' && thresholdErrors &&
                    <p role="alert" className="text-meta text-oxide">{thresholdErrors.join(' ')}</p>}
                </div>
                {draft.violationRule !== 'warn_only' && (
                  <Field label="Violation threshold" hint="Number of violations for the selected rule." error={thresholdErrors?.join(' ')}>
                    <Input type="number" min={1} max={maxStoredViolationThreshold} step={1} value={draft.violationThreshold}
                      onChange={(event) => {
                        const value = event.target.value
                        changeDraft((current) => ({ ...current, violationThreshold: value }))
                      }} />
                  </Field>
                )}
              </fieldset>
            </Panel>
            <ExamBuilderFooter examId={examId} step="security" examType={exam?.type} saving={saving}
              saveDisabled={saveBlocked || !dirty} nextDisabled={saveBlocked} />
          </form>
        )}
      </div>
      <ExamEditorLeaveDialog step="security" navigation={navigation} uncertain={saving || Boolean(uncertain)} />
    </ExamBuilderLayout>
  )
}
