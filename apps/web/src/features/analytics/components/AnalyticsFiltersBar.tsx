import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Field, Input, Segmented } from '@evalune/ui'
import type { AnalyticsAttemptScope, ExamAnalyticsFilters } from '@evalune/contracts'

const SCOPES = [
    { value: 'all', label: 'All submitted' },
    { value: 'exclude_flagged', label: 'Without flagged' },
    { value: 'include_cancelled', label: 'With cancelled' },
] as const satisfies readonly { value: AnalyticsAttemptScope; label: string }[]

/** The group applies this long after the last key press. */
const GROUP_DELAY_MS = 400

interface AnalyticsFiltersBarProps {
    value: ExamAnalyticsFilters
    onChange: (filters: ExamAnalyticsFilters) => void
    /** The index filters by group and dates; the exam page by attempts and dates (for the trend). */
    variant: 'index' | 'exam'
    /** `fieldErrors` of a 422, keyed by filter name. */
    errors?: Record<string, string[]>
    /** Shown at the right end of the row, centred on the inputs (the live status). */
    live?: ReactNode
}

/**
 * One row of filters above the charts, applied as they change (no Apply button): a date as soon as it is picked
 * or cleared, the group shortly after typing stops, the attempts switch at once.
 */
export function AnalyticsFiltersBar({ value, onChange, variant, errors = {}, live }: AnalyticsFiltersBarProps) {
    const [group, setGroup] = useState(value.group ?? '')
    useEffect(() => setGroup(value.group ?? ''), [value.group])

    // Latest props for the delayed group update.
    const latest = useRef({ value, onChange })
    latest.current = { value, onChange }
    useEffect(() => {
        if (group.trim() === (value.group ?? '').trim()) return
        const timer = window.setTimeout(() => latest.current.onChange({ ...latest.current.value, group: group.trim() || undefined }), GROUP_DELAY_MS)
        return () => window.clearTimeout(timer)
    }, [group, value.group])

    const setDate = (key: 'from' | 'to', date: string) => onChange({ ...value, [key]: date || undefined })

    return (
        <form className="analytics-filters" onSubmit={(event) => event.preventDefault()}>
            {variant === 'exam' && (
                <div className="analytics-filters__scope">
                    <Segmented
                        label="Attempts counted"
                        options={SCOPES}
                        value={value.attempts ?? 'all'}
                        onChange={(attempts) => onChange({ ...value, attempts })}
                    />
                </div>
            )}
            {variant === 'index' && (
                <Field label="Group" optional error={errors.group}>
                    <Input value={group} maxLength={120} placeholder="BIO 214 · Section A" onChange={(event) => setGroup(event.target.value)} />
                </Field>
            )}
            <Field label={variant === 'exam' ? 'Trend from' : 'From'} optional error={errors.from}>
                <Input type="date" value={value.from ?? ''} max={value.to || undefined} onChange={(event) => setDate('from', event.target.value)} />
            </Field>
            <Field label="To" optional error={errors.to}>
                <Input type="date" value={value.to ?? ''} min={value.from || undefined} onChange={(event) => setDate('to', event.target.value)} />
            </Field>
            {live && <div className="analytics-filters__live">{live}</div>}
        </form>
    )
}
