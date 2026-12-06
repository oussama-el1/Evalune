import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import type { StudentResultDetail, StudentResultPending, StudentResultPublished } from '@evalune/contracts'
import { Button, Chip, Icon, Notice, PageHeader, Panel, Progress, Spinner, buttonClasses } from '@evalune/ui'
import { NotFoundPage } from '@/features/public/SystemPages'
import { ApiError } from '@/lib/api'
import { StudentResultQuestionList } from '../components/StudentResultQuestionList'
import { getStudentResult, studentReportUrl } from '../student-results-api'
import { formatDate, formatDateTime, formatScore, percentOf } from '../student-results-format'

type Load = { kind: 'loading' } | { kind: 'missing' } | { kind: 'error' } | { kind: 'ready'; result: StudentResultDetail }

/**
 * US-39: one of my results. The notification of US-38 links here. Before publication the API sends a state
 * only, so this page has nothing else to show; after it, the score and the per-question correction.
 */
export function StudentResultPage() {
    const { examId = '' } = useParams()
    const [load, setLoad] = useState<Load>({ kind: 'loading' })

    const fetchResult = useCallback((isCancelled: () => boolean = () => false) => {
        setLoad({ kind: 'loading' })
        getStudentResult(examId)
            .then((result) => { if (!isCancelled()) setLoad({ kind: 'ready', result }) })
            .catch((error: unknown) => {
                if (isCancelled()) return
                const missing = error instanceof ApiError && (error.status === 404 || error.status === 422)
                setLoad({ kind: missing ? 'missing' : 'error' })
            })
    }, [examId])

    useEffect(() => {
        let cancelled = false
        fetchResult(() => cancelled)
        return () => { cancelled = true }
    }, [fetchResult])

    if (load.kind === 'missing') return <NotFoundPage />
    if (load.kind === 'loading') {
        return (
            <div role="status" aria-label="Loading your result" className="flex justify-center py-16 text-ever">
                <Spinner size={24} />
            </div>
        )
    }
    if (load.kind === 'error') {
        return (
            <Notice
                tone="error"
                title="Your result couldn't be loaded"
                action={<Button size="sm" onClick={() => fetchResult()}>Retry</Button>}
            >
                Check your connection and try again.
            </Notice>
        )
    }
    return load.result.state === 'published'
        ? <PublishedResult result={load.result} />
        : <UnpublishedResult result={load.result} />
}

function Breadcrumb({ title }: { title: string }) {
    return (
        <nav aria-label="Breadcrumb" className="mb-2 text-meta text-muted">
            <ol className="flex min-w-0 items-center gap-1.5">
                <li><Link to="/student/results" className="hover:text-ink">Results</Link></li>
                <li aria-hidden="true"><Icon name="chevronR" size={12} /></li>
                <li className="truncate text-ink-2" aria-current="page">{title}</li>
            </ol>
        </nav>
    )
}

/** Pending (submitted, waiting for publication) or Not published (the exam was cancelled). */
function UnpublishedResult({ result }: { result: StudentResultPending }) {
    const pending = result.state === 'pending'
    return (
        <div className="mx-auto max-w-[620px] py-8">
            <title>{`${result.exam.title} · Evalune`}</title>
            <PageHeader breadcrumb={<Breadcrumb title={result.exam.title} />} title={result.exam.title} />
            <Panel>
                <div className="flex gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ocean-100 text-ocean">
                        <Icon name={pending ? 'clock' : 'eyeOff'} />
                    </span>
                    <div>
                        <h2 className="text-card font-semibold">{pending ? 'Awaiting results' : 'Results will not be published'}</h2>
                        <p className="mt-1 text-[14px] text-muted">
                            {pending
                                ? `Your answers were submitted on ${formatDateTime(result.submittedAt)}. Your teacher is still reviewing them. You'll get a notification when results are published.`
                                : 'This exam was cancelled, so no results will be published for it. Contact your teacher if you have a question.'}
                        </p>
                        <dl className="mt-4 grid grid-cols-2 gap-3 text-[14px]">
                            <div><dt className="text-muted">Submitted</dt><dd>{formatDateTime(result.submittedAt)}</dd></div>
                            <div><dt className="text-muted">Status</dt><dd><Chip tone="info" icon="check">Submitted</Chip></dd></div>
                        </dl>
                    </div>
                </div>
            </Panel>
        </div>
    )
}

function PublishedResult({ result }: { result: StudentResultPublished }) {
    const { score } = result
    return (
        <>
            <title>{`${result.exam.title} · Evalune`}</title>
            <PageHeader
                breadcrumb={<Breadcrumb title={result.exam.title} />}
                title={result.exam.title}
                description={`Published ${formatDate(score.publishedAt)} by ${result.teacherName}`}
                actions={
                    <a className={buttonClasses()} href={studentReportUrl(result.exam.id)} download>
                        <Icon name="download" size={16} className="mr-2" />Download PDF
                    </a>
                }
            />
            <div className="grid gap-6 lg:grid-cols-[300px_1fr] lg:items-start">
                <Panel>
                    <p className="text-meta text-muted">Your score</p>
                    <p className="mt-1 font-mono text-[44px] font-medium leading-none tnum">
                        {formatScore(score.finalScore)}<span className="text-[24px] text-muted">/{formatScore(score.maxScore)}</span>
                    </p>
                    <div className="mt-3">
                        <Progress value={percentOf(score.finalScore, score.maxScore)} label={`Score ${percentOf(score.finalScore, score.maxScore)}%`} />
                    </div>
                    {score.penaltyPoints > 0 && !score.cancelled && (
                        <p className="mt-4 text-[14px] text-ink-2">
                            {formatScore(score.totalScore)} points, minus a penalty of {formatScore(score.penaltyPoints)} after an integrity review.
                        </p>
                    )}
                    {result.visibility === 'score_only' && !score.cancelled && (
                        <p className="mt-4 border-t border-line pt-4 text-[14px] text-muted">
                            Your teacher shares scores only for this exam, not the correct answers.
                        </p>
                    )}
                </Panel>
                {score.cancelled ? (
                    <Notice tone="error" title="This attempt was cancelled">
                        After an integrity review, your teacher cancelled this attempt, so its final score is 0. Contact your teacher if you have a question.
                    </Notice>
                ) : (
                    <StudentResultQuestionList questions={result.questions} />
                )}
            </div>
        </>
    )
}
