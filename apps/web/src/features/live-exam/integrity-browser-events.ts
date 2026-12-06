import type { IntegrityEventInput, SecurityLevel } from '@evalune/contracts'

type BrowserEvent = Pick<IntegrityEventInput, 'type' | 'durationMs' | 'details'>
type KeyboardLock = { lock(keys: string[]): Promise<void>; unlock(): void }
const FULLSCREEN_CORRELATION_MS = 150
const PRINT_EPISODE_MS = 1500

function editable(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('input, textarea, [contenteditable]:not([contenteditable="false"])'))
}

export function observeIntegrityBrowser({
  level, report, subscribeFullscreenExit, canObserve,
}: {
  level: SecurityLevel
  report: (event: BrowserEvent, occurredAt?: string) => void
  subscribeFullscreenExit: (callback: () => void) => () => void
  canObserve: () => boolean
}) {
  const listeners = new AbortController()
  const options = { signal: listeners.signal, capture: true }
  const armed = () => !listeners.signal.aborted && canObserve()
  const emit = (type: BrowserEvent['type']) => { if (armed()) report({ type }) }
  const block = (event: Event) => { if (armed() && event.cancelable) event.preventDefault() }
  let hidden = document.hidden
  let lastHide = -Infinity
  let blur: { started: number; occurredAt: string; visible: boolean } | undefined
  const fullscreenTimers = new Map<number, { observedAt: number; occurredAt: string }>()
  const lastClipboardKey = new Map<string, number>()
  let printUntil = -Infinity
  let extended = false
  let small = false

  function visibilityChanged() {
    const next = document.hidden
    if (next) {
      if (blur) blur.visible = false
      if (!hidden) {
        lastHide = performance.now()
        for (const [timer, exit] of fullscreenTimers) {
          if (lastHide - exit.observedAt > FULLSCREEN_CORRELATION_MS && armed()) {
            report({ type: 'FULLSCREEN_EXIT' }, exit.occurredAt)
          }
          window.clearTimeout(timer)
        }
        fullscreenTimers.clear()
        emit('TAB_HIDDEN')
      }
    }
    hidden = next
  }

  // Capture listeners on window also receive every element's focus and blur: only the window's own count.
  function focusLost(event: FocusEvent) {
    if (event.target !== window) return
    if (armed() && !blur) blur = { started: performance.now(), occurredAt: new Date().toISOString(), visible: !document.hidden }
  }

  function focusReturned(event: FocusEvent) {
    if (event.target !== window) return
    const episode = blur
    blur = undefined
    if (!episode || !armed()) return
    report({
      type: 'WINDOW_BLUR', durationMs: Math.min(2_147_483_647, Math.floor(performance.now() - episode.started)),
      details: { tabStayedVisible: episode.visible && !document.hidden },
    }, episode.occurredAt)
  }

  const unsubscribe = subscribeFullscreenExit(() => {
    if (!armed() || document.hidden || performance.now() - lastHide <= FULLSCREEN_CORRELATION_MS) return
    const occurredAt = new Date().toISOString()
    const timer = window.setTimeout(() => {
      fullscreenTimers.delete(timer)
      if (armed() && !document.hidden) report({ type: 'FULLSCREEN_EXIT' }, occurredAt)
    }, FULLSCREEN_CORRELATION_MS)
    fullscreenTimers.set(timer, { observedAt: performance.now(), occurredAt })
  })

  function clearFullscreenTimers() {
    for (const timer of fullscreenTimers.keys()) window.clearTimeout(timer)
    fullscreenTimers.clear()
  }

  function print(event: Event) {
    block(event)
    if (!armed() || performance.now() < printUntil) return
    printUntil = performance.now() + PRINT_EPISODE_MS
    emit('PRINT_ATTEMPT')
  }

  const clipboard = {
    copy: 'COPY_ATTEMPT', paste: 'PASTE_ATTEMPT', cut: 'CUT_ATTEMPT',
  } as const
  for (const [name, type] of Object.entries(clipboard)) {
    document.addEventListener(name, event => {
      if (level !== 'standard' || !editable(event.target)) block(event)
      const keyTime = lastClipboardKey.get(type)
      lastClipboardKey.delete(type)
      if (keyTime !== undefined && performance.now() - keyTime <= FULLSCREEN_CORRELATION_MS) return
      emit(type)
    }, options)
  }

  document.addEventListener('keydown', event => {
    if (!armed() || event.isComposing) return
    const key = event.key.toLowerCase()
    const command = event.ctrlKey || event.metaKey
    if (command && key === 'p') {
      if (event.repeat) block(event)
      else print(event)
      return
    }
    const clipboardType = command && !event.shiftKey && !event.altKey && ({ c: 'COPY_ATTEMPT', v: 'PASTE_ATTEMPT', x: 'CUT_ATTEMPT' } as const)[key as 'c']
    if (clipboardType) {
      if (event.repeat || level !== 'standard' || !editable(event.target)) {
        block(event)
        if (!event.repeat) {
          lastClipboardKey.set(clipboardType, performance.now())
          emit(clipboardType)
        }
      }
      return
    }
    const restricted = key === 'f12' || (command && ['s', 'u'].includes(key))
      || (command && event.shiftKey && ['i', 'j', 'c'].includes(key))
    if (restricted) {
      block(event)
      if (!event.repeat) emit('SHORTCUT_BLOCKED')
    }
  }, options)
  document.addEventListener('contextmenu', event => {
    if (level !== 'standard' || !editable(event.target)) block(event)
    emit('CONTEXT_MENU')
  }, options)
  document.addEventListener('selectstart', event => {
    if (editable(event.target)) return
    block(event)
    emit('SELECT_ATTEMPT')
  }, options)

  function sampleDisplay() {
    const next = (window.screen as Screen & { isExtended?: boolean }).isExtended
    if (next === true && !extended && armed()) {
      emit('SECOND_SCREEN')
      extended = true
    } else if (next === false) extended = false
    const nextSmall = window.innerWidth < 640 || window.innerHeight < 480
    if (nextSmall && !small && armed()) {
      emit('WINDOW_TOO_SMALL')
      small = true
    } else if (!nextSmall) small = false
  }

  document.addEventListener('visibilitychange', visibilityChanged, options)
  window.addEventListener('blur', focusLost, options)
  window.addEventListener('focus', focusReturned, options)
  window.addEventListener('beforeprint', print, options)
  window.addEventListener('afterprint', () => { printUntil = -Infinity }, options)
  window.addEventListener('resize', sampleDisplay, options)
  const displayTimer = window.setInterval(sampleDisplay, 1000)
  sampleDisplay()

  return {
    pause() {
      blur = undefined
      clearFullscreenTimers()
      lastClipboardKey.clear()
    },
    dispose() {
      listeners.abort()
      unsubscribe()
      window.clearInterval(displayTimer)
      clearFullscreenTimers()
    },
  }
}

// KeyboardLock is document-wide. Serialize acquisitions and releases so a
// late permission response from a retired scope cannot unlock its successor.
let keyboardOperations = Promise.resolve()

export function lockMaximumEscape() {
  const keyboard = (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard
  if (!keyboard) return
  let retired = false
  let acquired = false
  keyboardOperations = keyboardOperations.then(async () => {
    if (retired) return
    await keyboard.lock(['Escape'])
    acquired = true
  }).catch(() => {})
  return () => {
    retired = true
    keyboardOperations = keyboardOperations.then(() => {
      if (acquired) keyboard.unlock()
    }).catch(() => {})
  }
}
