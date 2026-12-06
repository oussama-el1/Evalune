import { useEffect, useRef, useState } from 'react'
import type { AnalyticsLiveEvent } from '@evalune/contracts'

/** `live`: the stream is open. `connecting`: (re)connecting. `offline`: no stream, the page refreshes on a timer. */
export type AnalyticsLiveState = 'connecting' | 'live' | 'offline'

const STREAM_URL = '/api/v1/analytics/live'
/** Changes arriving this close together cause one refetch. */
const BATCH_MS = 50
/** A closed stream (signed out, server restarting) is opened again after this long. */
const RECONNECT_MS = 5_000

interface Options {
    /** Refresh on a timer while the stream is not open (and always, with `alwaysPoll`). Default 10 s. */
    pollMs?: number
    /** Also refresh on the timer while live, for numbers no event announces (admin: sign-ups, attempts started). */
    alwaysPoll?: boolean
    enabled?: boolean
}

/**
 * Live updates of an analytics page (GET /analytics/live, Server-Sent Events). Calls `onChange` with the changed
 * exams, batched; with `[]` when the page should refresh everything (timer, reconnect, tab shown again).
 * The stream carries no scores: the page refetches through its usual routes.
 */
export function useAnalyticsLive(onChange: (events: AnalyticsLiveEvent[]) => void, { pollMs = 10_000, alwaysPoll = false, enabled = true }: Options = {}): AnalyticsLiveState {
    const [state, setState] = useState<AnalyticsLiveState>('connecting')
    const callback = useRef(onChange)
    callback.current = onChange
    const stateRef = useRef(state)
    stateRef.current = state

    // The stream.
    useEffect(() => {
        if (!enabled || typeof EventSource === 'undefined') {
            setState('offline')
            return
        }
        let source: EventSource | null = null
        let reconnect: number | undefined
        let batchTimer: number | undefined
        let batch: AnalyticsLiveEvent[] = []
        let connectedBefore = false
        let stopped = false

        const flush = () => {
            batchTimer = undefined
            const events = batch
            batch = []
            callback.current(events)
        }
        const queue = (event: AnalyticsLiveEvent | null) => {
            if (event) batch.push(event)
            batchTimer ??= window.setTimeout(flush, BATCH_MS)
        }

        const open = () => {
            if (stopped) return
            setState('connecting')
            source = new EventSource(STREAM_URL, { withCredentials: true })
            source.addEventListener('ready', () => {
                setState('live')
                // Changes may have been missed while the stream was down.
                if (connectedBefore) queue(null)
                connectedBefore = true
            })
            source.addEventListener('changed', (message) => {
                try {
                    queue(JSON.parse((message as MessageEvent<string>).data) as AnalyticsLiveEvent)
                } catch {
                    queue(null)
                }
            })
            source.onerror = () => {
                if (source?.readyState === EventSource.CLOSED) {
                    // Not retried by the browser (an HTTP error such as 401): try again later, refresh on the timer.
                    source.close()
                    setState('offline')
                    reconnect = window.setTimeout(open, RECONNECT_MS)
                } else {
                    setState('connecting')
                }
            }
        }
        open()

        return () => {
            stopped = true
            source?.close()
            window.clearTimeout(reconnect)
            window.clearTimeout(batchTimer)
        }
    }, [enabled])

    // The timer, and a refresh when the tab is shown again.
    useEffect(() => {
        if (!enabled) return
        const tick = window.setInterval(() => {
            if (document.visibilityState === 'visible' && (alwaysPoll || stateRef.current !== 'live')) callback.current([])
        }, pollMs)
        const onVisible = () => { if (document.visibilityState === 'visible') callback.current([]) }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
            window.clearInterval(tick)
            document.removeEventListener('visibilitychange', onVisible)
        }
    }, [enabled, pollMs, alwaysPoll])

    return state
}
