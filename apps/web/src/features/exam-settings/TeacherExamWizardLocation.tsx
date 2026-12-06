import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { GetLocationRuleResponse } from '@evalune/contracts'
import { Button, Field, Input, Notice, Panel, Spinner, Switch, Textarea } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { MapRadius } from '@/features/location'
import { getAuthenticationGeneration } from '@/lib/api'
import { useSession } from '@/lib/session'
import { getCurrentLocation, updateLocationRule } from './api'
import { ExamBuilderFooter, examSaveIntent } from './ExamBuilderFooter'
import { ExamBuilderLayout, ExamHydrationFeedback } from './ExamBuilderLayout'
import { classifyDraftSaveFailure, type DraftSaveFailure } from './draft-exam-api'
import { ExamEditorLeaveDialog, useExamEditorNavigation } from './exam-editor-navigation'
import type { PersistedExamEditor } from './exam-hydration'
import { examStepPath, isExamStepVisible } from './exam-builder-steps'
import { isLocationRadius, locationDraftFromRule, prepareLocation, rebaseLocationDraft, sameLocationValues,
  type LocationDraft, type LocationField, type LocationValues } from './location-rule-draft'
import { useLocationRule } from './use-location-rule'

type LocationProps = { examId: string; hydration: PersistedExamEditor }
type Submission = { draft: LocationDraft; values: LocationValues }
type Editor = {
  saved: GetLocationRuleResponse
  draft: LocationDraft
  failure?: DraftSaveFailure<Submission>
  review?: { rule: GetLocationRuleResponse }
}

export function TeacherExamWizardLocation(props: LocationProps) {
  const { state } = useSession()
  const authentication = getAuthenticationGeneration()
  const userId = state.status === 'signed-in' ? state.session.user.id : undefined
  return <LocationEditor key={`${authentication.id}:${userId}`} {...props} />
}

function LocationEditor({ examId, hydration }: LocationProps) {
  const toast = useToast()
  const [editor, setEditor] = useState<Editor | null>(null)
  const [saving, setSaving] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [advanceAfter, setAdvanceAfter] = useState<symbol | null>(null)
  const pending = useRef(false)
  const geoRequest = useRef<symbol | null>(null)
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState(false)
  const exam = hydration.state.status === 'ready' ? hydration.state.snapshot.exam : null
  const onSite = isExamStepVisible('location', exam?.type)
  const parentPending = hydration.state.status === 'loading' || hydration.state.status === 'invalidated'
  // A write or explicit recheck refreshes the parent pair without restarting an established rule read.
  const ruleExamId = onSite || (editor && parentPending) ? examId : undefined
  const { read, retry } = useLocationRule(ruleExamId)
  const [observed, setObserved] = useState<typeof read | null>(null)
  const failure = editor?.failure
  const uncertain = failure?.kind === 'uncertain'
  const conflict = failure?.kind === 'conflict'
  const locked = failure?.kind === 'locked'
  const draft = editor?.draft
  const prepared = draft && prepareLocation(draft)
  const invalid = Boolean(prepared && Object.keys(prepared.errors).length)
  const dirty = Boolean(editor && prepared && (invalid || !sameLocationValues(prepared.values,
    editor.saved ?? prepareLocation(locationDraftFromRule(null)).values)))
  const navigation = useExamEditorNavigation({
    examId, step: 'location', examType: exam?.type, protect: dirty || saving || Boolean(uncertain || editor?.review), pending,
  })
  const { acceptedLeave, requestAdvance } = navigation
  const formDisabled = (!onSite && !(saving && parentPending)) || Boolean(locked || navigation.waiting)
  const saveBlocked = !onSite || read.status !== 'ready' || Boolean(locked || uncertain || conflict || editor?.review || navigation.waiting)

  if (read.status === 'ready' && read !== observed) {
    setObserved(read)
    if (!editor) {
      setEditor({ saved: read.rule, draft: locationDraftFromRule(read.rule) })
    } else if (failure && (uncertain || conflict)) {
      if (read.rule && sameLocationValues(read.rule, failure.submitted.values)) {
        setEditor({ saved: read.rule, draft: rebaseLocationDraft(locationDraftFromRule(read.rule), failure.submitted.draft, editor.draft) })
      } else {
        setEditor({ ...editor, review: { rule: read.rule } })
      }
    } else {
      setEditor({ ...editor, saved: read.rule, draft: rebaseLocationDraft(locationDraftFromRule(read.rule), locationDraftFromRule(editor.saved), editor.draft) })
    }
  }

  useEffect(() => {
    if (!advanceAfter || parentPending) return
    setAdvanceAfter(null)
    if (hydration.readKey === advanceAfter && !saveBlocked && !dirty && !acceptedLeave.current) requestAdvance('saved')
  }, [advanceAfter, parentPending, hydration.readKey, saveBlocked, dirty, acceptedLeave, requestAdvance])

  useLayoutEffect(() => {
    if (!onSite) {
      geoRequest.current = null
      setLocating(false)
    }
    return () => { geoRequest.current = null }
  }, [onSite])

  function change(fields: Partial<LocationDraft>) {
    geoRequest.current = null
    setLocating(false)
    setAdvanceAfter(null)
    setEditor((current) => current && { ...current, draft: { ...current.draft, ...fields } })
  }

  async function locate() {
    const request = Symbol()
    const authentication = getAuthenticationGeneration()
    geoRequest.current = request
    setLocating(true)
    setGeoError(false)
    const isCurrent = () => geoRequest.current === request && authentication === getAuthenticationGeneration() &&
      navigation.mounted.current && !acceptedLeave.current
    try {
      const { coords } = await getCurrentLocation()
      if (isCurrent()) change({ centerLat: coords.latitude.toString(), centerLng: coords.longitude.toString() })
    } catch {
      if (isCurrent()) {
        setGeoError(true)
        setLocating(false)
      }
    }
  }

  function recheck() {
    if (!onSite || pending.current || read.status === 'loading' || acceptedLeave.current) return
    hydration.retry()
    retry()
  }

  function resolveRecovery(useSaved: boolean) {
    if (!onSite || read.status !== 'ready' || acceptedLeave.current) return
    setEditor((current) => current?.review ? {
      saved: current.review.rule, draft: useSaved ? locationDraftFromRule(current.review.rule) : current.draft,
    } : current)
    setAttempted(false)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!exam || !editor || !prepared || saveBlocked || pending.current || acceptedLeave.current) return
    const intent = examSaveIntent(event)
    setAttempted(true)
    if (invalid) return
    if (!dirty) {
      if (intent === 'next') requestAdvance('clean')
      return
    }
    const authentication = getAuthenticationGeneration()
    const isCurrent = () => navigation.mounted.current && !acceptedLeave.current && authentication === getAuthenticationGeneration()
    const submitted = { draft: editor.draft, values: prepared.values }
    pending.current = true
    setSaving(true)
    let refreshKey: symbol | undefined
    try {
      const confirmed = await hydration.write(async () => {
        try {
          return await updateLocationRule(exam.id, submitted.values, editor.saved)
        } finally {
          // Location claims the parent version. Refresh it even when the write outcome is unknown.
          if (authentication === getAuthenticationGeneration()) refreshKey = hydration.retry()
        }
      })
      if (!isCurrent()) return
      setEditor((current) => current && { saved: confirmed,
        draft: rebaseLocationDraft(locationDraftFromRule(confirmed), submitted.draft, current.draft) })
      setAttempted(false)
      toast.show({ tone: 'success', title: 'Location rule saved' })
      if (intent === 'next' && refreshKey) setAdvanceAfter(refreshKey)
    } catch (error) {
      if (!isCurrent()) return
      setEditor((current) => current && { ...current, failure: classifyDraftSaveFailure(error, submitted) })
    } finally {
      pending.current = false
      if (navigation.mounted.current) setSaving(false)
      navigation.finishWrite()
    }
  }

  function fieldError(field: LocationField) {
    if (attempted && prepared?.errors[field]) return prepared.errors[field]
    return draft?.[field] === failure?.submitted.draft[field] ? failure?.fieldErrors[field] : undefined
  }

  const radius = Number(draft?.radiusM)
  return (
    <ExamBuilderLayout examId={examId} step="location" saved={exam} title={exam?.title ?? 'On-site location'} dirty={dirty}>
      <div className="space-y-4">
        <ExamHydrationFeedback state={hydration.state.status === 'invalidated' ? { status: 'loading', examId } : hydration.state}
          retry={hydration.retry} hasSaved={false} />
        {exam && !onSite && <Notice tone="info" title="Location is available for on-site exams"
          action={<LinkButton to={examStepPath(examId, 'results')}>Results visibility</LinkButton>} />}
        {ruleExamId && read.status === 'loading' && <p role="status" className="flex items-center gap-2 text-muted"><Spinner /> Loading Location rule</p>}
        {ruleExamId && read.status === 'error' && (
          <Notice tone="error" title="Could not load the Location rule" action={onSite && <Button onClick={uncertain || conflict ? recheck : retry}>Retry Location rule</Button>}>
            {read.error instanceof Error ? read.error.message : 'Try loading the Location rule again.'}
          </Notice>
        )}
        {failure && !editor?.review && (
          <Notice tone={uncertain ? 'warning' : 'error'} title={uncertain ? 'Location save outcome unknown' : 'Could not save Location rule'}
            action={(uncertain || conflict) && onSite && read.status === 'ready' && <Button onClick={recheck}>Check saved Location rule</Button>}>
            {uncertain ? 'The request may have saved your changes. Check the saved rule before trying again.' : failure.message}
          </Notice>
        )}
        {editor?.review && (
          <Notice tone="warning" title="Saved Location differs from the submission">
            <p>{editor.review.rule === null ? 'The latest read found no saved rule.' : 'The latest read returned different saved settings.'} Your edits are still here.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button disabled={!onSite || navigation.waiting} onClick={() => resolveRecovery(false)}>Keep my edits</Button>
              <Button disabled={!onSite || navigation.waiting} onClick={() => resolveRecovery(true)}>Use saved Location</Button>
            </div>
          </Notice>
        )}
        {editor && draft && (onSite || parentPending) && (
          <form noValidate onSubmit={(event) => void save(event)} className="space-y-6">
            <Notice tone="info" title={editor.saved ? 'Saved Location rule' : 'Location verification is not configured'}>
              Location methods are optional for this draft.
            </Notice>
            <Panel title="Map area" actions={<Switch label="Use map area" checked={draft.mapEnabled} disabled={formDisabled}
              onChange={(mapEnabled) => change({ mapEnabled })} />}>
              <fieldset disabled={!draft.mapEnabled || formDisabled} className="grid min-w-0 gap-6 disabled:opacity-60 lg:grid-cols-[1fr_minmax(0,16rem)]">
                <legend className="sr-only">Map settings</legend>
                <div><MapRadius radius={isLocationRadius(radius) ? radius : 150} /><p className="mt-1 text-meta text-muted">Radius illustration</p></div>
                <div className="space-y-3">
                  <Field label="Latitude" error={fieldError('centerLat')}>
                    <Input type="number" min={-90} max={90} step="any" value={draft.centerLat}
                      onChange={(event) => change({ centerLat: event.target.value })} />
                  </Field>
                  <Field label="Longitude" error={fieldError('centerLng')}>
                    <Input type="number" min={-180} max={180} step="any" value={draft.centerLng}
                      onChange={(event) => change({ centerLng: event.target.value })} />
                  </Field>
                  <Button size="sm" icon="target" loading={locating} disabled={locating || !onSite} onClick={() => void locate()}>Use my current location</Button>
                  {geoError && <p role="alert" className="text-meta text-oxide">Could not obtain your location. Enter coordinates manually.</p>}
                  <Field label="Radius in metres" error={fieldError('radiusM')} hint="50–500 metres.">
                    <Input type="number" min={50} max={500} step={1} value={draft.radiusM}
                      onChange={(event) => change({ radiusM: event.target.value })} />
                  </Field>
                </div>
              </fieldset>
            </Panel>
            <Panel title="School network" actions={<Switch label="Use school network" checked={draft.networkEnabled} disabled={formDisabled}
              onChange={(networkEnabled) => change({ networkEnabled })} />}>
              <Field label="Allowed network ranges" error={fieldError('ipRanges')} hint="Enter IPv4 or IPv6 CIDRs separated by commas or new lines, for example 192.0.2.0/24.">
                <Textarea rows={3} disabled={!draft.networkEnabled || formDisabled} value={draft.ipRanges}
                  onChange={(event) => change({ ipRanges: event.target.value })} />
              </Field>
            </Panel>
            <Panel title="Room code" actions={<Switch label="Use room code" checked={draft.roomCodeEnabled} disabled={formDisabled}
              onChange={(roomCodeEnabled) => change({ roomCodeEnabled })} />}>
              <p className="text-body text-muted">The server manages the secret. Saving with this method disabled clears the secret.</p>
            </Panel>
            <ExamBuilderFooter examId={examId} step="location" examType="on_site" saving={saving}
              saveDisabled={saveBlocked || !dirty} nextDisabled={saveBlocked} />
          </form>
        )}
      </div>
      <ExamEditorLeaveDialog step="location" navigation={navigation} uncertain={saving || Boolean(uncertain)} />
    </ExamBuilderLayout>
  )
}
