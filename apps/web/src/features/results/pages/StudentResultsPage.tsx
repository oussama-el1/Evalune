import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { StudentResultSummary } from '@evalune/contracts'
import { Button, Chip, EmptyState, Icon, Notice, PageHeader, Panel, Spinner } from '@evalune/ui'
import { LinkButton } from '@/components/LinkButton'
import { getStudentResults } from '../student-results-api'
import { formatDate, formatScore } from '../student-results-format'

type Load = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; results: StudentResultSummary[] }

/** US-39: every exam I submitted. A score appears only once the teacher publishes results. */
export function StudentResultsPage() {
    const [load, setLoad] = useState<Load>({ kind: 'loading' })

    const fetchResults = useCallback((isCancelled: () => boolean = () => false) => {
        setLoad({ kind: 'loading' })
        getStudentResults()
            .then((results) => { if (!isCancelled()) setLoad({ kind: 'ready', results }) })
            .catch(() => { if (!isCancelled()) setLoad({ kind: 'error' }) })
    }, [])

    useEffect(() => {
        let cancelled = false
        fetchResults(() => cancelled)
        return () => { cancelled = true }
    }, [fetchResults])

    return (
        <>
            <title>Results · Evalune</title>
            <PageHeader title="Results" description="Your score and corrections appear here once your teacher publishes them." />
            {load.kind === 'loading' && (
                <div role="status" aria-label="Loading your results" className="flex justify-center py-16 text-ever">
                    <Spinner size={24} />
                </div>
            )}
            {load.kind === 'error' && (
                <Notice
                    tone="error"
                    title="Your results couldn't be loaded"
                    action={<Button size="sm" onClick={() => fetchResults()}>Retry</Button>}
                >
                    Check your connection and try again.
                </Notice>
            )}
            {load.kind === 'ready' && load.results.length === 0 && (
                <Panel>
                    <EmptyState title="No results yet" body="Exams you submit appear here. You'll get a notification when results are published." />
                </Panel>
            )}
            {load.kind === 'ready' && load.results.length > 0 && (
                <Panel padded={false}>
                    <ul>
                        {load.results.map((result) => <ResultRow key={result.exam.id} result={result} />)}
                    </ul>
                </Panel>
            )}
        </>
    )
}

function ResultRow({ result }: { result: StudentResultSummary }) {
    const { exam } = result
    const to = `/student/results/${exam.id}`
    return (
        <li className="flex flex-col gap-3 border-t border-line px-5 py-4 first:border-t-0 sm:flex-row sm:items-center">
            <Link to={to} className="group min-w-0 flex-1">
                <p className="font-semibold group-hover:text-ever">{exam.title}</p>
                <p className="flex flex-wrap gap-x-3 text-meta text-muted">
                    <span className="flex items-center gap-1">
                        <Icon name={exam.type === 'remote' ? 'wifi' : 'pin'} size={12} />
                        {exam.type === 'remote' ? 'Remote' : 'On site'}
                    </span>
                    <span>{formatDate(exam.windowStartsAt)}</span>
                </p>
            </Link>
            <div className="flex items-center gap-3">
                <ResultBadge result={result} />
                <LinkButton size="sm" to={to}>{result.state === 'published' ? 'View' : 'Details'}</LinkButton>
            </div>
        </li>
    )
}

function ResultBadge({ result }: { result: StudentResultSummary }) {
    if (result.state === 'pending') return <Chip tone="info" icon="clock">Awaiting results</Chip>
    if (result.state === 'not_published') return <Chip icon="eyeOff">Not published</Chip>
    const score = result.score!
    if (score.cancelled) return <Chip tone="error" icon="x">Attempt cancelled</Chip>
    return (
        <span className="font-mono font-semibold tnum">
            {formatScore(score.finalScore)}/{formatScore(score.maxScore)}
        </span>
    )
}
