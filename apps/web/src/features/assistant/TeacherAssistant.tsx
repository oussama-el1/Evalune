import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ASSISTANT_QUESTION_MAX_LENGTH, ASSISTANT_QUESTIONS_PER_MINUTE } from '@evalune/contracts'
import { Button, cx, Drawer, Icon, Notice, Spinner, Textarea } from '@evalune/ui'
import { ApiError } from '@/lib/api'
import { askAssistant, assistantErrorMessage } from './assistant-api'

interface Exchange {
  id: number
  question: string
  answer: string
  sources: string[]
  status: 'streaming' | 'done' | 'error' | 'stopped'
  error?: string
}

const SUGGESTIONS = [
  'How do I review short answers?',
  'How do I invite students to an exam?',
  'How do I publish results?',
]

/**
 * The teacher help assistant (decision G14): a round button at the bottom right opens a side panel where the
 * teacher asks how to use Evalune. Answers stream from POST /assistant/ask. The conversation stays while the
 * panel is closed and is forgotten on reload: nothing is saved.
 */
export function TeacherAssistant() {
  const [open, setOpen] = useState(false)
  const [exchanges, setExchanges] = useState<Exchange[]>([])
  const [draft, setDraft] = useState('')
  const [waitUntil, setWaitUntil] = useState<number | null>(null)
  const secondsLeft = useSecondsUntil(waitUntil)
  const controller = useRef<AbortController | null>(null)
  const nextId = useRef(1)
  const inputId = useId()
  const hintId = useId()
  const end = useRef<HTMLDivElement>(null)

  const busy = exchanges.some((exchange) => exchange.status === 'streaming')
  const limited = secondsLeft > 0
  const trimmed = draft.trim()
  const tooLong = trimmed.length > ASSISTANT_QUESTION_MAX_LENGTH

  // Stop a running answer when the teacher signs out or leaves the signed-in pages.
  useEffect(() => () => controller.current?.abort(), [])

  // The drawer focuses its first button when it opens; the teacher came to type.
  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => document.getElementById(inputId)?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open, inputId])

  // Follow the answer as it grows.
  const lastAnswer = exchanges.at(-1)?.answer
  useEffect(() => {
    if (open) end.current?.scrollIntoView?.({ block: 'end' })
  }, [open, exchanges.length, lastAnswer])

  function update(id: number, change: Partial<Exchange>) {
    setExchanges((list) => list.map((exchange) => (exchange.id === id ? { ...exchange, ...change } : exchange)))
  }

  async function ask(question: string, retryId?: number) {
    if (busy || limited) return
    const id = retryId ?? nextId.current++
    const fresh: Exchange = { id, question, answer: '', sources: [], status: 'streaming' }
    setExchanges((list) => (retryId ? list.map((exchange) => (exchange.id === id ? fresh : exchange)) : [...list, fresh]))
    if (!retryId) setDraft('')

    const abort = new AbortController()
    controller.current = abort
    let received = false
    try {
      const result = await askAssistant(question, {
        signal: abort.signal,
        onDelta: (text) => {
          received = true
          setExchanges((list) => list.map((exchange) => (exchange.id === id ? { ...exchange, answer: exchange.answer + text } : exchange)))
        },
      })
      update(id, { answer: result.answer, sources: result.sources, status: 'done' })
    } catch (error) {
      if (abort.signal.aborted) {
        update(id, { status: 'stopped' })
        return
      }
      if (error instanceof ApiError && error.status === 429 && !received) {
        // Nothing was asked: give the question back and say when the next one is possible.
        setWaitUntil(Date.now() + (error.retryAfterSeconds ?? 60) * 1000)
        if (retryId) {
          update(id, { status: 'error', error: 'Not sent: the question limit was reached.' })
        } else {
          setExchanges((list) => list.filter((exchange) => exchange.id !== id))
          setDraft(question)
        }
        return
      }
      // Partial text is not trustworthy after an error (ai-service.md): drop it.
      update(id, { status: 'error', answer: '', error: assistantErrorMessage(error) })
    } finally {
      if (controller.current === abort) controller.current = null
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (trimmed && !tooLong) void ask(trimmed)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter starts a new line; never while an IME is composing.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label="Open the help assistant"
          title="Help assistant"
          className="fixed right-4 bottom-4 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full border border-ever bg-ever text-white shadow-[0_12px_32px_-12px_rgba(23,27,26,.55)] transition-[background,transform] duration-150 hover:bg-ever-700 active:translate-y-px sm:right-6 sm:bottom-6 print:hidden"
        >
          <Icon name="message" size={22} />
          {busy && <span className="absolute top-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-signal" aria-hidden="true" />}
        </button>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Help assistant"
        description="Ask how to do something in Evalune. Answers come from the help pages and can be wrong, so check before acting."
        footer={
          <form onSubmit={submit} className="flex w-full flex-col gap-2">
            {limited && (
              <Notice tone="warning" title="Question limit reached">
                You can ask {ASSISTANT_QUESTIONS_PER_MINUTE} questions per minute. You can ask again in {secondsLeft} s.
              </Notice>
            )}
            <label htmlFor={inputId} className="sr-only">Your question</label>
            <Textarea
              id={inputId}
              rows={2}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="How do I…"
              invalid={tooLong}
              aria-describedby={hintId}
              className="resize-none"
            />
            <div className="flex items-center justify-between gap-3">
              <span id={hintId} className={cx('text-meta', tooLong ? 'text-oxide' : 'text-muted')}>
                {tooLong
                  ? `${trimmed.length} / ${ASSISTANT_QUESTION_MAX_LENGTH} characters: shorten your question.`
                  : 'Enter to send, Shift+Enter for a new line.'}
              </span>
              {busy ? (
                <Button size="sm" icon="stop" onClick={() => controller.current?.abort()}>Stop</Button>
              ) : (
                <Button type="submit" size="sm" variant="primary" icon="send" disabled={!trimmed || tooLong || limited}>Send</Button>
              )}
            </div>
          </form>
        }
      >
        {exchanges.length === 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-ink-2">For example:</p>
            <ul className="flex flex-col gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    disabled={limited}
                    onClick={() => void ask(suggestion)}
                    className="w-full rounded-lg border border-line px-3 py-2 text-left text-[14px] text-ink hover:border-ever/40 hover:bg-ever-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <ol role="log" aria-label="Conversation" aria-live="polite" className="flex flex-col gap-4">
            {exchanges.map((exchange) => (
              <li key={exchange.id} className="flex flex-col gap-2">
                <p className="ml-8 self-end rounded-lg bg-ever-50 px-3 py-2 text-[14px] whitespace-pre-wrap text-ink wrap-anywhere">
                  <span className="sr-only">You: </span>{exchange.question}
                </p>
                <AnswerBubble exchange={exchange} onRetry={() => void ask(exchange.question, exchange.id)} retryDisabled={busy || limited} />
              </li>
            ))}
          </ol>
        )}
        <div ref={end} />
      </Drawer>
    </>
  )
}

function AnswerBubble({ exchange, onRetry, retryDisabled }: { exchange: Exchange; onRetry: () => void; retryDisabled: boolean }) {
  if (exchange.status === 'error') {
    return (
      <div role="alert" className="mr-8 flex flex-col items-start gap-2 rounded-lg border border-oxide/30 bg-oxide-100/60 px-3 py-2 text-[14px] text-ink">
        <span><span className="sr-only">Assistant: </span>{exchange.error}</span>
        <Button size="sm" icon="refresh" onClick={onRetry} disabled={retryDisabled}>Try again</Button>
      </div>
    )
  }
  const streaming = exchange.status === 'streaming'
  return (
    // aria-busy keeps screen readers from reading every piece: they read the answer once it is complete.
    <div aria-busy={streaming} className="mr-8 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[14px] text-ink">
      <span className="sr-only">Assistant: </span>
      {streaming && exchange.answer === '' ? (
        <span className="inline-flex items-center gap-2 text-muted"><Spinner size={14} /> Looking through the help pages…</span>
      ) : (
        <p className="whitespace-pre-wrap wrap-anywhere">
          {exchange.answer}
          {streaming && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-ink-2" aria-hidden="true" />}
        </p>
      )}
      {exchange.status === 'stopped' && <p className="mt-1 text-meta text-muted">Stopped.</p>}
      {exchange.status === 'done' && exchange.sources.length > 0 && (
        <p className="mt-2 text-meta text-muted">From the help pages: {exchange.sources.join(' · ')}</p>
      )}
    </div>
  )
}

/** Whole seconds left until `until` (0 when past or null), updated every second. */
function useSecondsUntil(until: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until === null) return
    setNow(Date.now())
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= until) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000))
}
