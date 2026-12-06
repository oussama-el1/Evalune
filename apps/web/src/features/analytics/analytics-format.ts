/** "68.6%", or "–" when nobody counts. */
export function formatPercent(value: number | null): string {
    return value === null ? '–' : `${formatNumber(value)}%`
}

/** Points: whole numbers as is, else up to 2 decimals. */
export function formatNumber(value: number): string {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100)
}

export function formatDay(iso: string | null): string {
    if (!iso) return 'No date'
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
