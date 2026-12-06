import { useEffect, useId, useRef, useState } from 'react'
import { cx, Icon, Spinner } from '@evalune/ui'

/*
 * The interactive exam card on the Welcome page: a ticking timer and a question you can answer,
 * which "saves" the way the real exam page does (Saving… → Saved 09:41:07). Demo only: nothing is
 * sent anywhere.
 */

const START_SECONDS = 38 * 60 + 12 // 00:38:12
/** The timer stops after this, so a page left open does not tick forever. */
export const RUN_LIMIT_SECONDS = 2 * 60
const SAVE_DELAY_MS = 700
const OPTIONS = ['Golgi apparatus', 'Mitochondrion', 'Lysosome']

/** 2292 → "00:38:12" */
export function formatDuration(totalSeconds: number) {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, '0')).join(':')
}

/**
 * A countdown that stops by itself after `maxRunSeconds`, so a forgotten tab does no work. Like the
 * real exam timer, it does not subtract 1 every second (intervals drift, and slow down in
 * background tabs); it computes the time left from an end time.
 */
function useCountdown(totalSeconds: number, { enabled, maxRunSeconds }: { enabled: boolean; maxRunSeconds: number }) {
  const [remaining, setRemaining] = useState(totalSeconds)

  useEffect(() => {
    if (!enabled) return
    const endsAt = Date.now() + totalSeconds * 1000
    const stopsAt = Math.max(0, totalSeconds - maxRunSeconds) // the value the display freezes on
    const id = window.setInterval(() => {
      const next = Math.max(stopsAt, Math.ceil((endsAt - Date.now()) / 1000))
      setRemaining(next) // same number as before → React skips the re-render
      if (next === stopsAt) window.clearInterval(id) // limit reached: stop for good
    }, 250)
    return () => window.clearInterval(id) // cleanup when the page is left
  }, [totalSeconds, maxRunSeconds, enabled])

  return remaining
}

type SaveState = { status: 'idle' } | { status: 'saving' } | { status: 'saved'; at: Date }

/** Fakes the server round trip of `answer:save`: "saving" now, "saved" a moment later. */
function useFakeSave(delayMs: number) {
  const [state, setState] = useState<SaveState>({ status: 'idle' })
  const timeout = useRef<number | undefined>(undefined)

  // Only cleanup here: if the page is left mid-save, cancel the pending timer.
  useEffect(() => () => window.clearTimeout(timeout.current), [])

  function save() {
    window.clearTimeout(timeout.current) // a new answer replaces a save still in flight
    setState({ status: 'saving' })
    timeout.current = window.setTimeout(() => setState({ status: 'saved', at: new Date() }), delayMs)
  }

  return [state, save] as const
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function ExamPreview() {
  // Lazy initial state: the function runs once, on the first render only.
  // People who ask their system for reduced motion get a still timer.
  const [ticking] = useState(() => !prefersReducedMotion())
  const remaining = useCountdown(START_SECONDS, { enabled: ticking, maxRunSeconds: RUN_LIMIT_SECONDS })
  const [answer, setAnswer] = useState<string | null>(null)
  const [saveState, save] = useFakeSave(SAVE_DELAY_MS)
  const id = useId()

  function choose(option: string) {
    setAnswer(option)
    save()
  }

  return (
    <figure aria-labelledby={`${id}-caption`}>
      <div className="rounded-xl border border-line bg-surface">
        <div className="flex h-11 items-center justify-between border-b border-line px-4 text-meta">
          <span className="font-medium">Cell Biology — Midterm</span>
          {/* role="timer" is never read aloud on its own, so it does not interrupt every second. */}
          <span role="timer" aria-label="Time left" className="tnum font-mono text-ink">
            {formatDuration(remaining)}
          </span>
        </div>

        <div className="p-5">
          <p className="text-meta text-muted">Question 12 of 32 · 1 point</p>
          {/* Real radio buttons: arrow keys, Tab and screen readers work with no extra code. */}
          <fieldset className="mt-2">
            <legend className="text-[15px] font-medium">Which organelle is the primary site of ATP synthesis?</legend>
            <div className="mt-4 space-y-2">
              {OPTIONS.map((option) => (
                <label
                  key={option}
                  className={cx(
                    'group flex h-10 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 text-[14px]',
                    'transition-[border-color,background-color,transform] duration-200 ease-out hover:border-line-strong active:scale-[0.99]',
                    // Styled from the input's state with CSS :has(), so React does not compute these classes.
                    'has-checked:border-ever has-checked:bg-ever-50 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ever',
                  )}
                >
                  <input
                    type="radio"
                    name={`${id}-answer`}
                    value={option}
                    checked={answer === option}
                    onChange={() => choose(option)}
                    className="sr-only"
                  />
                  <span className="flex h-4 w-4 items-center justify-center rounded-full border border-line-strong transition-colors duration-200 group-has-checked:border-ever">
                    <span className="h-2 w-2 scale-0 rounded-full bg-ever transition-transform duration-200 ease-out group-has-checked:scale-100" />
                  </span>
                  {option}
                </label>
              ))}
            </div>
          </fieldset>

          {/* A live region: screen readers announce its changes ("Saved 09:41:07") without moving focus. */}
          <p role="status" className="mt-4 flex h-5 items-center gap-1.5 text-meta">
            {saveState.status === 'idle' && <span className="text-muted">Not answered yet</span>}
            {saveState.status === 'saving' && (
              <span key="saving" className="flex animate-fade-in items-center gap-1.5 text-muted">
                <Spinner size={14} />
                Saving…
              </span>
            )}
            {saveState.status === 'saved' && (
              // A new key on every save remounts the element, so the animation plays again.
              <span key={saveState.at.getTime()} className="flex animate-fade-in items-center gap-1.5 text-leaf">
                <Icon name="check" size={14} className="animate-draw [stroke-dasharray:24]" />
                Saved {saveState.at.toLocaleTimeString('en-GB')}
              </span>
            )}
          </p>
        </div>
      </div>
      <figcaption id={`${id}-caption`} className="mt-3 text-meta text-muted">
        Try it: choose an answer and watch it save, the way it does during a real exam.
      </figcaption>
    </figure>
  )
}
