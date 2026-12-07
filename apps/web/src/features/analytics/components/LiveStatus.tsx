import type { AnalyticsLiveState } from '../useAnalyticsLive'

const LABEL: Record<AnalyticsLiveState, string> = {
    live: 'Live',
    connecting: 'Connecting',
    offline: 'Auto-refresh',
}

const HINT: Record<AnalyticsLiveState, string> = {
    live: 'Numbers update as soon as students submit, grades change or alerts arrive.',
    connecting: 'Connecting to live updates.',
    offline: 'Live updates are unavailable: the numbers refresh every few seconds.',
}

function formatTime(date: Date): string {
    return date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

/** "● Live · Updated 14:03:22": the state of the live stream and when the numbers were last loaded. */
export function LiveStatus({ state, updatedAt }: { state: AnalyticsLiveState; updatedAt: Date | null }) {
    return (
        <p className={`analytics-live analytics-live--${state}`} title={HINT[state]} aria-live="polite">
            <span className="analytics-live__dot" aria-hidden="true" />
            <span className="analytics-live__label">{LABEL[state]}</span>
            {updatedAt && <span className="analytics-live__time">Updated {formatTime(updatedAt)}</span>}
            <span className="sr-only">{HINT[state]}</span>
        </p>
    )
}
