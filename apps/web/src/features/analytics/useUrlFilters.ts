import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import type { ExamAnalyticsFilters } from '@evalune/contracts'
import { filterQuery } from './analytics-api'

const FILTER_KEYS = ['group', 'from', 'to', 'attempts'] as const
type FilterKey = (typeof FILTER_KEYS)[number]

/** The page's filters, kept in the URL so a reload or a shared link keeps them. Other URL keys are ignored. */
export function useUrlFilters<Filters extends ExamAnalyticsFilters>(): [Filters, (next: Filters) => void] {
    const [params, setParams] = useSearchParams()
    const query = params.toString()

    const filters = useMemo(() => readFilters(new URLSearchParams(query)) as Filters, [query])
    const setFilters = useCallback((next: Filters) => setParams(filterQuery(next), { replace: true }), [setParams])

    return [filters, setFilters]
}

/** A wrong value (say attempts=everyone) is passed on: the API answers 422 and the filters bar shows why. */
function readFilters(params: URLSearchParams): ExamAnalyticsFilters {
    const filters: Partial<Record<FilterKey, string>> = {}
    for (const key of FILTER_KEYS) {
        const value = params.get(key)
        if (value) filters[key] = value
    }
    return filters as ExamAnalyticsFilters
}
