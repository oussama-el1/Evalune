import { useEffect, useState } from 'react'

export type ExamDeadline = {
  serverTime: number
  endsAt: number
  localDeadline: number
}

/** Project an authoritative deadline onto the browser's monotonic clock. */
export function reconcileExamDeadline(
  previous: ExamDeadline | undefined, serverTime: number, endsAt: number, sentAt: number,
): ExamDeadline | null {
  if (previous && (serverTime < previous.serverTime
    || (serverTime === previous.serverTime && endsAt !== previous.endsAt))) return null

  // The server sampled during the request. Anchoring at send time conservatively
  // includes time spent waiting for the response instead of gifting it to the timer.
  const observedDeadline = sentAt + (endsAt - serverTime)
  // Keep the earliest estimate. A changed deadline shifts the previous estimate
  // by the actual server-side change, so Recovery alone cannot add time.
  const localDeadline = previous
    ? Math.min(observedDeadline, previous.localDeadline + (endsAt - previous.endsAt))
    : observedDeadline
  return { serverTime, endsAt, localDeadline }
}

/** Render ticks only refresh the display. They do not measure time. */
export function useExamClock(enabled: boolean) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const update = () => tick((value) => value + 1)
    const interval = window.setInterval(update, 250)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [enabled])
  return performance.now()
}
