/** Scores are JSON numbers with at most 2 decimals (C6): 3 stays "3", 2.5 shows "2.5". */
export function formatScore(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100)
}

export function formatDate(iso: string | null): string {
    if (!iso) return 'Not scheduled'
    return new Date(iso).toLocaleDateString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    })
}

export function formatDateTime(iso: string): string {
    return new Date(iso).toLocaleString('en-GB', {
        weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    })
}

export function percentOf(score: number, max: number): number {
    return max > 0 ? Math.round((score / max) * 100) : 0
}
