import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Button, Notice, Panel, Segmented, type SegmentedOption } from '@evalune/ui'
import type { SimilarAnswersStatusFilter } from '@evalune/contracts'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { SimilarAnswerCaseCard } from '../components/SimilarAnswerCaseCard'
import {
    checkSimilarAnswers,
    dismissSimilarityPair,
    escalateSimilarityPair,
    getSimilarAnswers,
} from '../grading-api'
import type { SimilarAnswersResponse } from '../grading-types'
import '../styles/grading.css'

/** While a check runs, the page asks again this often (like the US-35 suggestions). */
const POLL_MS = 5000

function errorText(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.code === 'NOT_IMPLEMENTED') {
            return "Integrity review isn't available yet, so this pair stays as it is. Try again once it ships."
        }
        return error.message
    }
    return 'Something went wrong. Try again.'
}

/**
 * TeacherSimilarAnswers (US-36): short answers that look alike between students, side by side. The teacher
 * starts a check, then dismisses each pair (false positive) or escalates it to an integrity review.
 */
export function SimilarAnswersPage() {
    const { examId } = useParams<{ examId: string }>()
    const [filter, setFilter] = useState<SimilarAnswersStatusFilter>('open')
    const [data, setData] = useState<SimilarAnswersResponse | null>(null)
    const [loadFailed, setLoadFailed] = useState(false)
    const [busy, setBusy] = useState(false)
    const [actionError, setActionError] = useState<string | null>(null)
    const toast = useToast()

    const load = useCallback(async (signal?: AbortSignal) => {
        if (!examId) return
        try {
            const next = await getSimilarAnswers(examId, filter, signal)
            setData(next)
            setLoadFailed(false)
        } catch (error) {
            if (!signal?.aborted) setLoadFailed(true)
        }
    }, [examId, filter])

    useEffect(() => {
        const controller = new AbortController()
        void load(controller.signal)
        return () => controller.abort()
    }, [load])

    const running = data?.check.status === 'running'
    useEffect(() => {
        if (!running) return
        const timer = window.setTimeout(() => { void load() }, POLL_MS)
        return () => window.clearTimeout(timer)
    }, [running, data, load])

    async function act(run: () => Promise<unknown>, doneTitle?: string) {
        setBusy(true)
        setActionError(null)
        try {
            await run()
            if (doneTitle) toast.show({ tone: 'success', title: doneTitle })
            await load()
        } catch (error) {
            setActionError(errorText(error))
        } finally {
            setBusy(false)
        }
    }

    if (loadFailed && !data) return <p role="alert">Could not load the similar answers of this exam.</p>
    if (!data) return <p>Loading similar answers...</p>

    const { check, counts, canCheck } = data
    const filters: SegmentedOption<SimilarAnswersStatusFilter>[] = [
        { value: 'open', label: `To decide (${counts.open})` },
        { value: 'dismissed', label: `Dismissed (${counts.dismissed})` },
        { value: 'escalated', label: `Escalated (${counts.escalated})` },
    ]

    return (
        <>
            <ExamHeader exam={data.exam} active="grading" />

            <div className="similar-answers-page">
                <Notice tone="info" title="Similarity is a signal, not proof">
                    Short answers about the same concept naturally overlap. Compare the wording and context before
                    making a decision. Only answer texts are sent to the AI, never names.
                </Notice>

                {!canCheck && (
                    <Notice tone="info" title="Available once the exam is closed">
                        Answers are compared after the exam closes, and until results are published.
                    </Notice>
                )}

                {check.status === 'failed' && (
                    <Notice
                        tone="warning"
                        title="The similarity check is unavailable"
                        action={canCheck && (
                            <Button type="button" size="sm" disabled={busy} onClick={() => act(() => checkSimilarAnswers(data.exam.id))}>
                                Try again
                            </Button>
                        )}
                    >
                        {check.reason ?? 'The AI was unavailable.'} The pairs already found are kept.
                    </Notice>
                )}

                {actionError && <Notice tone="error" title="That didn't work">{actionError}</Notice>}

                <Panel
                    title="Check similar answers"
                    sub={data.shortAnswerQuestionCount === 0
                        ? 'This exam has no short-answer questions to compare.'
                        : checkSummary(check.status, check.finishedAt, check.pairCount)}
                >
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={!canCheck || busy || running || data.shortAnswerQuestionCount === 0}
                        onClick={() => act(() => checkSimilarAnswers(data.exam.id))}
                    >
                        {running ? 'Checking…' : check.status === 'not_checked' ? 'Check similar answers' : 'Check again'}
                    </Button>
                    {!data.aiAvailable && check.status !== 'failed' && (
                        <p className="grading-panel-message mt-2">The AI is unavailable right now; a check will wait and retry.</p>
                    )}
                </Panel>

                <Segmented label="Pairs to show" options={filters} value={filter} onChange={setFilter} />

                {data.pairs.length > 0 ? (
                    <div className="similar-answers-page__cases">
                        {data.pairs.map((pair) => (
                            <SimilarAnswerCaseCard
                                key={pair.id}
                                pair={pair}
                                canDecide={canCheck}
                                busy={busy}
                                onDismiss={(pairId) => act(() => dismissSimilarityPair(pairId), 'Similarity dismissed')}
                                onEscalate={(pairId) => act(() => escalateSimilarityPair(pairId), 'Sent to integrity review')}
                            />
                        ))}
                    </div>
                ) : (
                    <Panel title="Similar answers">
                        <p className="grading-panel-message">{emptyText(filter, check.status)}</p>
                    </Panel>
                )}
            </div>
        </>
    )
}

function checkSummary(status: SimilarAnswersResponse['check']['status'], finishedAt: string | null, pairCount: number | null): string {
    if (status === 'running') return 'Comparing the short answers of every student…'
    if (status === 'not_checked') return 'Compares the short answers of every student, question by question.'
    const when = finishedAt ? new Date(finishedAt).toLocaleString() : 'earlier'
    if (status === 'failed') return `The last check did not finish (${when}).`
    return `Last checked ${when}: ${pairCount ?? 0} pair${pairCount === 1 ? '' : 's'} at 80% or more.`
}

function emptyText(filter: SimilarAnswersStatusFilter, status: SimilarAnswersResponse['check']['status']): string {
    if (filter === 'dismissed') return 'No pairs dismissed.'
    if (filter === 'escalated') return 'No pairs escalated.'
    if (status === 'not_checked') return 'Not checked yet.'
    if (status === 'running') return 'Checking…'
    return 'No similar-answer pairs need a decision.'
}
