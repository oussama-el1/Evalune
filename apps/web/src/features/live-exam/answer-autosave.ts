import type {
  AssignedQuestionResponse, RecoverAttemptResponse, SavedAttemptAnswerResponse,
  SaveAttemptAnswerRequest, SaveAttemptAnswerResponse,
} from '@evalune/contracts'
import { ApiError } from '@/lib/api'
import type { LocalAnswer } from './StudentQuestion'

type Content = { kind: 'choice'; selectedOptionIds: string[] } | { kind: 'short'; text: string | null }
type Issue = { kind: 'unable' | 'reconcile' | 'invalid'; message: string }
type ValidationIssue = { kind: 'invalid'; message: string }
type Operation = {
  readonly version: number
  readonly content: Content
  readonly payload: SaveAttemptAnswerRequest
  blockedCredential?: string
  attempts: number
  recovered: boolean
  phase: 'queued' | 'sending' | 'reconciling' | 'held'
  controller: AbortController | null
}
type Entry = {
  question: AssignedQuestionResponse
  confirmed: Content
  version: number
  savedAt: string | null
  local: LocalAnswer | null
  operation: Operation | null
  issue: Issue | null
  timer: ReturnType<typeof setTimeout> | null
}

export type AnswerSaveState = 'checking' | 'saved' | 'unsaved' | 'saving' | 'unable' | 'reconcile' | 'invalid'
export type AnswerSaveStatus = { state: AnswerSaveState; message: string; savedAt?: string; retry: boolean }

const CHOICE_DELAY_MS = 120
const SHORT_DELAY_MS = 650
const MAX_CONCURRENT = 2
const MAX_SEND_ATTEMPTS = 3

function emptyContent(question: AssignedQuestionResponse): Content {
  return question.type === 'short' ? { kind: 'short', text: null } : { kind: 'choice', selectedOptionIds: [] }
}

function sameContent(a: Content, b: Content) {
  return a.kind === b.kind && (a.kind === 'short'
    ? a.text === (b as typeof a).text
    : a.selectedOptionIds.length === (b as typeof a).selectedOptionIds.length
      && a.selectedOptionIds.every((id, index) => id === (b as typeof a).selectedOptionIds[index]))
}

function localOf(content: Content): LocalAnswer {
  return content.kind === 'short'
    ? { selectedOptionIds: [], text: content.text ?? '' }
    : { selectedOptionIds: [...content.selectedOptionIds], text: '' }
}

function normalize(question: AssignedQuestionResponse, answer: LocalAnswer): Content | ValidationIssue {
  if (question.type === 'short') {
    if (answer.text === '') return { kind: 'short', text: null }
    if (!/\S/u.test(answer.text)) return { kind: 'invalid', message: 'Enter an answer or clear the field completely.' }
    if (answer.text.includes('\0')) return { kind: 'invalid', message: 'Remove the NUL character before saving.' }
    if ([...answer.text].length > 10_000) return { kind: 'invalid', message: 'Use at most 10,000 Unicode characters.' }
    return { kind: 'short', text: answer.text }
  }
  const selected = new Set(answer.selectedOptionIds)
  if (selected.size !== answer.selectedOptionIds.length
    || [...selected].some((id) => !question.optionOrder.includes(id))
    || (question.type === 'qcm_single' && selected.size > 1)) {
    return { kind: 'invalid', message: 'Choose only options assigned to this Question.' }
  }
  return { kind: 'choice', selectedOptionIds: question.optionOrder.filter((id) => selected.has(id)) }
}

function fromSaved(question: AssignedQuestionResponse, saved: SavedAttemptAnswerResponse): Content | null {
  if (!Number.isInteger(saved.version) || saved.version < 1 || !Number.isFinite(Date.parse(saved.savedAt))) return null
  if (!Array.isArray(saved.selectedOptionIds)) return null
  const value = normalize(question, {
    selectedOptionIds: saved.selectedOptionIds,
    text: saved.text ?? '',
  })
  return value.kind !== 'invalid' ? value : null
}

function payloadOf(version: number, content: Content): SaveAttemptAnswerRequest {
  return content.kind === 'short'
    ? { version, text: content.text }
    : { version, selectedOptionIds: [...content.selectedOptionIds] }
}

function validAssignments(questions: AssignedQuestionResponse[], answers: SavedAttemptAnswerResponse[]) {
  const assigned = new Set<string>()
  const underlying = new Set<string>()
  for (const question of questions) {
    if (!question || !question.examQuestionId || !question.questionId
      || assigned.has(question.examQuestionId) || underlying.has(question.questionId)
      || !['qcm_single', 'qcm_multiple', 'short'].includes(question.type)
      || !Array.isArray(question.options) || !Array.isArray(question.optionOrder)
      || question.options.length !== question.optionOrder.length
      || new Set(question.optionOrder).size !== question.optionOrder.length
      || question.options.some((option, index) => !option || option.id !== question.optionOrder[index])) return false
    assigned.add(question.examQuestionId)
    underlying.add(question.questionId)
  }
  // Recovery normally limits rows to the assigned Questions. Extra rows cannot
  // establish a receipt for any displayed Question, so ignore them safely.
  return answers.every((answer) => answer && typeof answer.questionId === 'string')
    && new Set(answers.map((answer) => answer.questionId)).size === answers.length
}

/** Owns one authenticated Attempt's local edits and immutable Answer operations. */
export class AnswerAutosave {
  private readonly entries = new Map<string, Entry>()
  private readonly listeners = new Set<() => void>()
  private revision = 0
  private active = 0
  private retired = true
  private epoch = 0
  private observedAt = -1
  private hydrated = false
  private authoritativeWritable = false

  constructor(private readonly options: {
    attemptId: string
    send: (questionId: string, payload: SaveAttemptAnswerRequest, signal: AbortSignal) => Promise<SaveAttemptAnswerResponse>
    recover: () => Promise<RecoverAttemptResponse>
    canWrite: () => boolean
    credential?: () => string | undefined
    isScopeActive?: () => boolean
  }) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  getRevision = () => this.revision
  private changed() { this.revision++; for (const listener of this.listeners) listener() }
  private scopeActive() { return this.options.isScopeActive?.() ?? true }
  private mayWrite() { return this.scopeActive() && this.authoritativeWritable && this.options.canWrite() }

  activate() {
    this.retired = false
    this.pump()
  }

  retire() {
    this.retired = true
    this.epoch++
    this.active = 0
    for (const entry of this.entries.values()) {
      if (entry.timer) clearTimeout(entry.timer)
      entry.timer = null
      if (entry.operation) {
        entry.operation.controller?.abort()
        entry.operation.controller = null
        entry.operation.phase = 'held'
        entry.issue = { kind: 'unable', message: 'A save was interrupted. Check its result before continuing.' }
      }
    }
  }

  /** Recovery is authoritative, but an older observation cannot downgrade an acknowledgement. */
  observe(value: { attemptId: string; status: string; questions: AssignedQuestionResponse[]; answers?: SavedAttemptAnswerResponse[] }, receivedAt: number) {
    if (this.retired || !this.scopeActive() || value.attemptId !== this.options.attemptId || receivedAt < this.observedAt) return
    this.observedAt = receivedAt
    this.authoritativeWritable = false
    if (value.status !== 'in_progress' && value.status !== 'disconnected') return
    if (!Array.isArray(value.questions) || !value.questions.length) return
    const answers = value.answers ?? []
    if (!Array.isArray(answers) || !validAssignments(value.questions, answers)) return
    this.authoritativeWritable = value.status === 'in_progress'
    const rows = new Map(answers.map((answer) => [answer.questionId, answer]))
    for (const question of value.questions) {
      let entry = this.entries.get(question.questionId)
      if (!entry) {
        entry = { question, confirmed: emptyContent(question), version: 0, savedAt: null,
          local: null, operation: null, issue: null, timer: null }
        this.entries.set(question.questionId, entry)
      } else if (entry.question.examQuestionId !== question.examQuestionId) {
        entry.issue = { kind: 'reconcile', message: 'The Question assignment changed. Keep your edit and check the Attempt.' }
        continue
      } else entry.question = question

      const saved = rows.get(question.questionId)
      const incoming = saved ? fromSaved(question, saved) : emptyContent(question)
      if (!incoming) {
        entry.issue = { kind: 'unable', message: 'The saved Answer could not be verified. Check again before saving.' }
        continue
      }
      const version = saved?.version ?? 0
      if (version < entry.version) continue
      if (version === entry.version && !sameContent(incoming, entry.confirmed)) {
        if (!entry.local) entry.local = localOf(entry.confirmed)
        entry.confirmed = incoming
        entry.savedAt = saved?.savedAt ?? null
        if (entry.operation) entry.operation.phase = 'held'
        entry.issue = { kind: 'reconcile', message: 'The saved Answer differs at the same version. Review it before retrying.' }
        continue
      }
      if (version > entry.version) {
        entry.confirmed = incoming
        entry.version = version
        entry.savedAt = saved?.savedAt ?? null
        if (entry.operation) {
          if (version === entry.operation.version && sameContent(incoming, entry.operation.content)) {
            this.confirm(entry, entry.operation, saved!.savedAt)
          } else {
            entry.operation.phase = 'held'
            entry.issue = { kind: 'reconcile', message: 'Another Answer version was saved. Review your unsaved edit before retrying.' }
          }
        } else if (entry.local) {
          const local = normalize(question, entry.local)
          if ('kind' in local && local.kind !== 'invalid' && sameContent(local, incoming)) entry.local = null
          else entry.issue = { kind: 'reconcile', message: 'The server has a newer Answer. Review your unsaved edit before retrying.' }
        }
      }
      if (entry.issue?.kind === 'unable' && !entry.operation) entry.issue = null
    }
    this.hydrated = true
    this.changed()
    this.pump()
  }

  effective(question: AssignedQuestionResponse): LocalAnswer {
    const entry = this.entries.get(question.questionId)
    if (!entry || entry.question.examQuestionId !== question.examQuestionId) return localOf(emptyContent(question))
    return entry.local ?? localOf(entry.confirmed)
  }

  edit(question: AssignedQuestionResponse, answer: LocalAnswer) {
    const entry = this.entries.get(question.questionId)
    if (this.retired || !this.mayWrite() || !entry || entry.question.examQuestionId !== question.examQuestionId) return
    entry.local = { selectedOptionIds: [...answer.selectedOptionIds], text: answer.text }
    const content = normalize(question, entry.local)
    if (entry.issue?.kind !== 'reconcile') entry.issue = content.kind === 'invalid' ? content : null
    if (!entry.operation && !entry.issue && content.kind !== 'invalid' && sameContent(content, entry.confirmed)) entry.local = null
    if (!entry.operation) {
      if (entry.local && !entry.issue) this.schedule(entry, question.type === 'short' ? SHORT_DELAY_MS : CHOICE_DELAY_MS)
      else if (entry.timer) { clearTimeout(entry.timer); entry.timer = null }
    }
    this.changed()
  }

  status(questionId: string): AnswerSaveStatus {
    if (!this.hydrated) return { state: 'checking', message: 'Checking saved answers…', retry: false }
    const entry = this.entries.get(questionId)
    if (!entry) return { state: 'checking', message: 'Checking saved answer…', retry: false }
    if (entry.issue) return { state: entry.issue.kind, message: entry.issue.message, retry: entry.issue.kind !== 'invalid' }
    if (entry.operation?.phase === 'queued' && (entry.operation.blockedCredential || !this.mayWrite())) {
      return { state: 'unsaved', message: 'Unsaved changes', retry: false }
    }
    if (entry.operation) return entry.operation.phase === 'held'
      ? { state: 'unable', message: 'Unable to confirm this save.', retry: true }
      : { state: 'saving', message: entry.operation.phase === 'reconciling' ? 'Checking saved answer…' : 'Saving changes…', retry: false }
    if (entry.local) return { state: 'unsaved', message: 'Unsaved changes', retry: false }
    return { state: 'saved', message: 'Saved', savedAt: entry.savedAt ?? undefined, retry: false }
  }

  summary(): AnswerSaveStatus {
    if (!this.hydrated) return { state: 'checking', message: 'Checking saved answers…', retry: false }
    const statuses = [...this.entries.keys()].map((id) => this.status(id))
    for (const state of ['invalid', 'reconcile', 'unable', 'saving', 'unsaved'] as const) {
      if (statuses.some((status) => status.state === state)) {
        const labels = { invalid: 'Answer needs correction', reconcile: 'Review unsaved answer',
          unable: 'Unable to save', saving: 'Saving changes…', unsaved: 'Unsaved changes' }
        return { state, message: labels[state], retry: state === 'unable' && statuses.some((status) => status.retry) }
      }
    }
    return { state: 'saved', message: 'All changes saved', retry: false }
  }

  /** Flush edit debounce timers. In-flight operations keep their retry backoff. */
  flushDebounced() {
    for (const entry of this.entries.values()) {
      if (!entry.operation && entry.timer) {
        clearTimeout(entry.timer)
        entry.timer = null
      }
    }
    this.pump()
  }

  hasUnresolved() { return this.summary().state !== 'saved' }

  retry(questionId?: string) {
    if (this.retired || !this.scopeActive()) return
    for (const [id, entry] of this.entries) {
      if (questionId && questionId !== id) continue
      if (entry.issue?.kind === 'invalid') continue
      if (entry.operation) {
        if (entry.issue?.kind === 'unable') entry.operation.recovered = false
        entry.issue = null
        void this.reconcile(entry, entry.operation)
      } else if (entry.issue) {
        void this.recheck(entry)
      } else if (entry.local) {
        entry.issue = null
        this.schedule(entry, 0)
      }
    }
    this.changed()
  }

  /** A newer server version requires a deliberate choice; neither action runs implicitly. */
  resolveConflict(questionId: string, choice: 'keep-local' | 'use-saved') {
    if (this.retired || !this.scopeActive()) return
    const entry = this.entries.get(questionId)
    if (!entry || entry.issue?.kind !== 'reconcile' || entry.operation?.phase === 'sending'
      || entry.operation?.phase === 'reconciling') return
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = null
    if (choice === 'keep-local' && (!entry.local || !this.mayWrite())) return
    if (choice === 'keep-local' && entry.local) {
      const content = normalize(entry.question, entry.local)
      if (content.kind === 'invalid') {
        entry.issue = { kind: 'reconcile', message: `${content.message} Then choose whether to save your edit.` }
        this.changed()
        return
      }
    }
    entry.operation = null
    entry.issue = null
    if (choice === 'use-saved') entry.local = null
    else this.schedule(entry, 0)
    this.changed()
  }

  private async recheck(entry: Entry) {
    const epoch = this.epoch
    try {
      const recovered = await this.options.recover()
      if (epoch !== this.epoch || this.retired || !this.scopeActive()) return
      if (recovered.attemptId !== this.options.attemptId) throw new Error('Attempt identity changed.')
      this.observe(recovered, performance.now())
    } catch {
      if (epoch !== this.epoch || this.retired || !this.scopeActive()) return
      entry.issue = entry.issue?.kind === 'reconcile'
        ? { kind: 'reconcile', message: 'Could not check the newer saved Answer. Check again before choosing what to keep.' }
        : { kind: 'unable', message: 'Could not check the saved Answer. Try again.' }
      this.changed()
    }
  }

  eligibilityChanged() { this.pump(); this.changed() }

  private schedule(entry: Entry, delay: number) {
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = setTimeout(() => { entry.timer = null; this.pump() }, delay)
  }

  private pump() {
    if (this.retired || !this.mayWrite()) return
    for (const entry of this.entries.values()) {
      if (this.active >= MAX_CONCURRENT) break
      if (entry.operation?.phase === 'queued' && !entry.timer) {
        const blocked = entry.operation.blockedCredential
        if (blocked && blocked === this.options.credential?.()) continue
        void this.send(entry, entry.operation)
      } else if (!entry.operation && !entry.timer && entry.local && !entry.issue) {
        const content = normalize(entry.question, entry.local)
        if ('message' in content) { entry.issue = content; this.changed(); continue }
        if (sameContent(content, entry.confirmed)) { entry.local = null; this.changed(); continue }
        const version = entry.version + 1
        const operation: Operation = { version, content, payload: payloadOf(version, content),
          attempts: 0, recovered: false, phase: 'queued', controller: null }
        entry.operation = operation
        void this.send(entry, operation)
      }
    }
  }

  private async send(entry: Entry, operation: Operation) {
    if (this.retired || !this.mayWrite() || this.active >= MAX_CONCURRENT || entry.operation !== operation) return
    const credential = this.options.credential?.()
    operation.blockedCredential = undefined
    operation.phase = 'sending'
    operation.attempts++
    const controller = new AbortController()
    operation.controller = controller
    const epoch = this.epoch
    this.active++
    this.changed()
    try {
      const receipt = await this.options.send(entry.question.questionId, operation.payload, controller.signal)
      if (epoch !== this.epoch || entry.operation !== operation) return
      if (!this.scopeActive()) { this.retire(); return }
      if (receipt.questionId !== entry.question.questionId || receipt.version !== operation.version
        || !Number.isFinite(Date.parse(receipt.savedAt))) throw new Error('The save receipt could not be verified.')
      this.confirm(entry, operation, receipt.savedAt)
    } catch (cause) {
      if (epoch !== this.epoch || entry.operation !== operation) return
      if (!this.scopeActive()) { this.retire(); return }
      if (cause instanceof ApiError && cause.code === 'EXAM_CONNECTION_REQUIRED' && credential) {
        // This request was refused before mutation. Hold the same operation
        // until an authorized Recovery has made a new credential usable.
        operation.attempts--
        operation.blockedCredential = credential
        operation.phase = 'queued'
      } else if (cause instanceof ApiError && cause.status === 409) {
        void this.reconcile(entry, operation)
      } else if (cause instanceof ApiError && [401, 403, 404, 422].includes(cause.status)) {
        operation.phase = 'held'
        entry.issue = { kind: 'unable', message: cause.message }
      } else if (operation.attempts < MAX_SEND_ATTEMPTS) {
        operation.phase = 'queued'
        this.schedule(entry, operation.attempts === 1 ? 500 : 1500)
      } else {
        void this.reconcile(entry, operation)
      }
      this.changed()
    } finally {
      if (epoch === this.epoch) {
        operation.controller = null
        this.active--
        this.pump()
      }
    }
  }

  private confirm(entry: Entry, operation: Operation, savedAt: string) {
    if (entry.operation !== operation) return
    entry.confirmed = operation.content
    entry.version = operation.version
    entry.savedAt = savedAt
    entry.operation = null
    entry.issue = null
    if (entry.local) {
      const latest = normalize(entry.question, entry.local)
      if ('kind' in latest && latest.kind !== 'invalid' && sameContent(latest, entry.confirmed)) entry.local = null
      else if ('kind' in latest && latest.kind === 'invalid') entry.issue = latest
      else this.schedule(entry, entry.question.type === 'short' ? SHORT_DELAY_MS : CHOICE_DELAY_MS)
    }
    this.changed()
  }

  private async reconcile(entry: Entry, operation: Operation) {
    if (this.retired || entry.operation !== operation || operation.phase === 'reconciling') return
    operation.phase = 'reconciling'
    entry.issue = null
    const epoch = this.epoch
    this.changed()
    try {
      const recovered = await this.options.recover()
      if (epoch !== this.epoch || entry.operation !== operation) return
      if (!this.scopeActive()) { this.retire(); return }
      if (recovered.attemptId !== this.options.attemptId) throw new Error('Attempt identity changed.')
      this.observe(recovered, performance.now())
      if (entry.operation !== operation) return
      // Recovery can include saved Answers after locking or submission while
      // deliberately hiding Questions. A matching receipt still resolves the
      // in-flight operation without reopening editing.
      const saved = Array.isArray(recovered.answers)
        ? recovered.answers.find((row) => row.questionId === entry.question.questionId) : undefined
      const persisted = saved ? fromSaved(entry.question, saved) : null
      if (saved && persisted && saved.version === operation.version && sameContent(persisted, operation.content)) {
        this.confirm(entry, operation, saved.savedAt)
        return
      }
      if (!this.mayWrite()) {
        operation.phase = 'held'
        entry.issue = { kind: 'unable', message: 'Saving is paused by the current Attempt state. Keep this edit and check status.' }
        return
      }
      const version = saved?.version ?? 0
      if (version === operation.version - 1 && !operation.recovered) {
        operation.recovered = true
        operation.phase = 'queued'
        this.schedule(entry, 0)
      } else {
        operation.phase = 'held'
        entry.issue = version > operation.version - 1
          ? { kind: 'reconcile', message: 'The server has another Answer version. Review your edit before retrying.' }
          : { kind: 'unable', message: 'Could not confirm this save. Retry will check the server again.' }
      }
    } catch {
      if (epoch !== this.epoch || entry.operation !== operation) return
      operation.phase = 'held'
      entry.issue = { kind: 'unable', message: 'Could not check whether this Answer was saved. Retry to check again.' }
    } finally { if (epoch === this.epoch) this.changed() }
  }
}
