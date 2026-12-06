import { useCallback, useLayoutEffect, useRef, useState } from 'react'

type Lifetime = { retired: boolean }
type FullscreenRequest = {
  lifetime: Lifetime
  target: HTMLElement
  phase: 'pending' | 'entered' | 'exiting'
}

// Both routes request the document root. A browser element alone cannot identify
// which route requested it, so each request also holds a document-wide claim.
let current: FullscreenRequest | null = null

async function release(request: FullscreenRequest) {
  if (current !== request || request.phase === 'exiting') return
  if (document.fullscreenElement !== request.target || !document.exitFullscreen) {
    current = null
    return
  }

  request.phase = 'exiting'
  try {
    await document.exitFullscreen()
  } catch {
    // The browser owns fullscreen. A failed exit must not grant another route ownership.
  } finally {
    if (current === request) current = null
  }
}

export function useExamFullscreen() {
  const [active, setActive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lifetime = useRef<Lifetime | null>(null)
  const exitListeners = useRef(new Set<() => void>())
  const subscribeExit = useCallback((listener: () => void) => {
    exitListeners.current.add(listener)
    return () => { exitListeners.current.delete(listener) }
  }, [])

  useLayoutEffect(() => {
    const owner = { retired: false }
    lifetime.current = owner
    const update = () => {
      const request = current
      const ownsTarget = request?.lifetime === owner && request.phase === 'entered'
      const showingTarget = ownsTarget && document.fullscreenElement === request.target
      setActive(showingTarget)
      if (ownsTarget && !showingTarget) {
        current = null
        for (const listener of exitListeners.current) listener()
      }
    }
    const failed = (event: Event) => {
      if (current?.lifetime === owner && current.phase === 'pending'
        && (event.target === current.target || event.target === document)) {
        setError('The browser could not enter fullscreen. Allow fullscreen and try again.')
      }
    }
    update()
    document.addEventListener('fullscreenchange', update)
    document.addEventListener('fullscreenerror', failed)
    return () => {
      owner.retired = true
      if (lifetime.current === owner) lifetime.current = null
      document.removeEventListener('fullscreenchange', update)
      document.removeEventListener('fullscreenerror', failed)
      if (current?.lifetime === owner && current.phase === 'entered') void release(current)
    }
  }, [])

  const enter = useCallback(async () => {
    const owner = lifetime.current
    if (!owner || owner.retired) return false
    const target = document.documentElement
    if (current?.phase === 'exiting' || (current?.phase === 'pending' && !current.lifetime.retired)) return false
    if (current?.lifetime === owner && current.phase === 'entered' && document.fullscreenElement === target) return true
    if (document.fullscreenElement) {
      setError('Exit the current fullscreen view, then try again.')
      return false
    }
    if (!document.fullscreenEnabled || !target.requestFullscreen) {
      setError('Fullscreen is unavailable in this browser. Open the exam in a supported desktop browser.')
      return false
    }

    const request: FullscreenRequest = { lifetime: owner, target, phase: 'pending' }
    current = request
    setError(null)
    try {
      await target.requestFullscreen()
      if (current !== request) return false
      if (owner.retired) {
        await release(request)
        return false
      }
      if (document.fullscreenElement !== target) {
        current = null
        setError('Fullscreen did not start. Try again.')
        return false
      }
      request.phase = 'entered'
      setActive(true)
      return true
    } catch {
      if (current === request) {
        current = null
        if (!owner.retired) setError('The browser declined fullscreen. Allow fullscreen and try again.')
      }
      return false
    }
  }, [])

  const ownsFullscreen = useCallback(() => {
    const request = current
    return Boolean(request && request.lifetime === lifetime.current
      && request.phase === 'entered' && document.fullscreenElement === request.target)
  }, [])

  const exit = useCallback(() => {
    const request = current
    if (request?.lifetime === lifetime.current && request.phase === 'entered') void release(request)
  }, [])

  return { active, error, enter, exit, ownsFullscreen, subscribeExit }
}
