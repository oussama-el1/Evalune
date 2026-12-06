import { useEffect, useState } from 'react'
import { Button, Field, Input, Segmented } from '@evalune/ui'
import type { AnalyticsAttemptScope, ExamAnalyticsFilters } from '@evalune/contracts'

const SCOPES = [
    { value: 'all', label: 'All submitted' },
    { value: 'exclude_flagged', label: 'Without flagged' },
    { value: 'include_cancelled', label: 'With cancelled' },
] as const satisfies readonly { value: AnalyticsAttemptScope; label: string }[]

interface AnalyticsFiltersBarProps {
    value: ExamAnalyticsFilters
    onChange: (filters: ExamAnalyticsFilters) => void
    /** The index filters by group; the exam page by attempts (and dates, for the trend). */
    variant: 'index' | 'exam'
    /** `fieldErrors` of a 422, keyed by filter name. */
    errors?: Record<string, string[]>
}

/** One row of filters above the charts. Text and dates apply on "Apply"; the attempts switch at once. */
export function AnalyticsFiltersBar({ value, onChange, variant, errors = {} }: AnalyticsFiltersBarProps) {
    const [draft, setDraft] = useState(value)
    useEffect(() => setDraft(value), [value])
    const dirty = (draft.group ?? '') !== (value.group ?? '') || (draft.from ?? '') !== (value.from ?? '') || (draft.to ?? '') !== (value.to ?? '')
    const hasFilters = Boolean(value.group || value.from || value.to || (value.attempts && value.attempts !== 'all'))

    return (
        <form
            className="analytics-filters"
            onSubmit={(event) => {
                event.preventDefault()
                onChange({ ...value, group: draft.group, from: draft.from, to: draft.to })
            }}
        >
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
                    <Input
                        value={draft.group ?? ''}
                        maxLength={120}
                        placeholder="BIO 214 · Section A"
                        onChange={(event) => setDraft({ ...draft, group: event.target.value })}
                    />
                </Field>
            )}
            <Field label={variant === 'exam' ? 'Trend from' : 'From'} optional error={errors.from}>
                <Input type="date" value={draft.from ?? ''} onChange={(event) => setDraft({ ...draft, from: event.target.value })} />
            </Field>
            <Field label="To" optional error={errors.to}>
                <Input type="date" value={draft.to ?? ''} min={draft.from || undefined} onChange={(event) => setDraft({ ...draft, to: event.target.value })} />
            </Field>
            <div className="analytics-filters__actions">
                <Button type="submit" size="sm" disabled={!dirty}>Apply</Button>
                {hasFilters && (
                    <Button type="button" size="sm" variant="tertiary" onClick={() => onChange({})}>Clear</Button>
                )}
            </div>
        </form>
    )
}
