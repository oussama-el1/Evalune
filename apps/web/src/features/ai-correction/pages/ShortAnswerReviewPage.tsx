import { useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Notice } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { LinkButton } from '@/components/LinkButton'
import { ApiError } from '@/lib/api'
import { GradingSuggestionPanel } from '../components/GradingSuggestionPanel'
import { ScoreOverridePanel, scoreButtonsFor } from '../components/ScoreOverridePanel'
import { ShortAnswerQuestionPanel } from '../components/ShortAnswerQuestionPanel'
import { StudentAnswerPanel } from '../components/StudentAnswerPanel'
import { getAnswerGrading, getShortAnswerQueue, setFinalGrade, streamSuggestion } from '../grading-api'
import type { ShortAnswerGradingResponse, ShortAnswerQueueItem, ShortAnswerQueueResponse } from '../grading-types'
import '../styles/grading.css'

/** How often a pending suggestion is checked again. */
const POLL_MS = 5000
const PAGE_SIZE = 100

/** Loads the whole queue (an exam has at most a few hundred short answers), in the server's order. */
async function loadQueue(examId: string, questionId?: string): Promise<ShortAnswerQueueResponse> {
    const first = await getShortAnswerQueue(examId, { questionId, limit: PAGE_SIZE })
    const items = [...first.items]
    while (items.length < first.total) {
        const next = await getShortAnswerQueue(examId, { questionId, limit: PAGE_SIZE, offset: items.length })
        if (next.items.length === 0) break
        items.push(...next.items)
    }
    return { ...first, items }
}

function errorText(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.code === 'AI_UNAVAILABLE') return 'The AI is unavailable right now. Grade by hand; nothing is lost.'
        if (error.code === 'TOO_MANY_REQUESTS') return `Too many AI requests. Try again in ${error.retryAfterSeconds ?? 60} seconds.`
        if (error.fieldErrors?.score?.[0]) return error.fieldErrors.score[0]
        return error.message
    }
    return 'Something went wrong. Try again.'
}

/**
 * TeacherShortAnswerReview and TeacherShortAnswerReviewAiDown (US-35): one answer at a time, with the reference,
 * the AI suggestion (score, reason, confidence) and the teacher's final score. The AI-down state comes from the
 * data (a failed suggestion, or the AI unavailable), not from a separate page.
 */
export function ShortAnswerReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const [searchParams] = useSearchParams()
    const questionId = searchParams.get('questionId') ?? undefined

    const [queue, setQueue] = useState<ShortAnswerQueueResponse | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [index, setIndex] = useState(0)
    const [grading, setGrading] = useState<ShortAnswerGradingResponse | null>(null)
    const [score, setScore] = useState<number | null>(null)
    const [comment, setComment] = useState('')
    const [streamingText, setStreamingText] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [aiMessage, setAiMessage] = useState<string | null>(null)

    const items = queue?.items ?? []
    const current: ShortAnswerQueueItem | undefined = items[index]
    const currentId = current?.answerId

    useEffect(() => {
        if (!examId) return
        let cancelled = false
        loadQueue(examId, questionId)
            .then((data) => { if (!cancelled) setQueue(data) })
            .catch((error: unknown) => { if (!cancelled) setLoadError(errorText(error)) })
        return () => { cancelled = true }
    }, [examId, questionId])

    const showGrading = useCallback((data: ShortAnswerGradingResponse) => {
        setGrading(data)
        setQueue((previous) => previous && {
            ...previous,
            items: previous.items.map((item) => item.answerId !== data.answerId ? item : {
                ...item,
                aiStatus: data.suggestion.status,
                aiScore: data.suggestion.score,
                aiConfidence: data.suggestion.confidence,
                finalScore: data.finalScore,
                confirmedAt: data.confirmedAt,
            }),
        })
    }, [])

    // Load the current answer; reset the form to what is saved.
    useEffect(() => {
        if (!currentId) return
        const controller = new AbortController()
        setGrading(null)
        setSaveError(null)
        setAiMessage(null)
        getAnswerGrading(currentId, controller.signal)
            .then((data) => {
                showGrading(data)
                setScore(data.finalScore)
                setComment(data.comment ?? '')
            })
            .catch((error: unknown) => {
                if (!controller.signal.aborted) setLoadError(errorText(error))
            })
        return () => controller.abort()
    }, [currentId, showGrading])

    // A pending suggestion is checked again until the queue worker finishes it.
    const isPending = grading?.suggestion.status === 'pending' && streamingText === null
    useEffect(() => {
        if (!isPending || !currentId) return
        const timer = window.setTimeout(() => {
            getAnswerGrading(currentId).then(showGrading).catch(() => undefined)
        }, POLL_MS)
        return () => window.clearTimeout(timer)
    }, [isPending, currentId, grading, showGrading])

    async function save(value: number) {
        if (!grading) return
        setSaving(true)
        setSaveError(null)
        try {
            const saved = await setFinalGrade(grading.answerId, { score: value, comment: comment.trim() || null })
            showGrading(saved)
            setScore(saved.finalScore)
        } catch (error) {
            setSaveError(errorText(error))
        } finally {
            setSaving(false)
        }
    }

    function accept() {
        if (grading?.suggestion.status !== 'ready' || grading.suggestion.score === null) return
        setScore(grading.suggestion.score)
        void save(grading.suggestion.score)
    }

    async function retry() {
        if (!grading) return
        const answerId = grading.answerId
        setAiMessage(null)
        setStreamingText('')
        try {
            const saved = await streamSuggestion(answerId, {
                onDelta: (text) => setStreamingText((previous) => (previous ?? '') + text),
            })
            showGrading(saved)
        } catch (error) {
            setAiMessage(errorText(error))
            // The server saved the suggestion as failed (or left it as it was): show what it has.
            getAnswerGrading(answerId).then(showGrading).catch(() => undefined)
        } finally {
            setStreamingText(null)
        }
    }

    // Keyboard shortcuts of the design: a = accept, 0–9 = score (whole-point buttons), ← / → = previous / next.
    const scoreKeys = grading ? scoreButtonsFor(grading.question.points) : null
    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            const target = event.target as HTMLElement
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || event.metaKey || event.ctrlKey || event.altKey) return
            if (event.key === 'ArrowRight') setIndex((value) => Math.min(items.length - 1, value + 1))
            else if (event.key === 'ArrowLeft') setIndex((value) => Math.max(0, value - 1))
            else if (event.key === 'a' && !saving && streamingText === null) accept()
            else if (/^[0-9]$/.test(event.key) && scoreKeys?.includes(Number(event.key))) setScore(Number(event.key))
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    })

    if (loadError) return <p role="alert">{loadError}</p>
    if (!queue) return <p>Loading short answers...</p>

    if (items.length === 0) {
        return (
            <>
                <ExamHeader exam={queue.exam} active="grading" />
                <Notice tone="info" title="No short answers to review">
                    Short answers appear here once students submit.
                </Notice>
                <div className="mt-4">
                    <LinkButton to={`/teacher/exams/${queue.exam.id}/grading`} size="sm">Back to grading</LinkButton>
                </div>
            </>
        )
    }

    const reviewedCount = items.filter((item) => item.confirmedAt !== null).length
    const hasSuggestion = grading?.suggestion.status === 'ready' && grading.suggestion.score !== null

    return (
        <>
            <ExamHeader exam={queue.exam} active="grading" />

            {!grading ? (
                <p>Loading answer...</p>
            ) : (
                <div className="short-answer-review-layout">
                    <div className="short-answer-review-layout__main">
                        <ShortAnswerQuestionPanel question={grading.question} />
                        <StudentAnswerPanel
                            grading={grading}
                            answerNumber={index + 1}
                            totalAnswers={items.length}
                            reviewedAnswers={reviewedCount}
                            isFirstAnswer={index === 0}
                            isLastAnswer={index === items.length - 1}
                            onPrevious={() => setIndex(index - 1)}
                            onNext={() => setIndex(index + 1)}
                        />
                    </div>

                    <aside className="short-answer-review-layout__sidebar">
                        <GradingSuggestionPanel
                            suggestion={grading.suggestion}
                            aiAvailable={grading.aiAvailable}
                            maxPoints={grading.question.points}
                            streamingText={streamingText}
                            busy={saving || streamingText !== null}
                            onAccept={accept}
                            onRetry={() => void retry()}
                        />
                        {aiMessage && (
                            <p className="grading-suggestion__error" role="alert">{aiMessage}</p>
                        )}

                        <ScoreOverridePanel
                            title={hasSuggestion ? 'Override' : 'Score'}
                            maxPoints={grading.question.points}
                            score={score}
                            comment={comment}
                            onScoreChange={setScore}
                            onCommentChange={setComment}
                            onSave={() => { if (score !== null) void save(score) }}
                            saving={saving}
                            error={saveError}
                        />

                        <p className="short-answer-review__shortcuts">
                            Shortcuts: A accept{scoreKeys ? ` · 0–${scoreKeys.at(-1)} score` : ''} · ← → navigate
                        </p>
                    </aside>
                </div>
            )}
        </>
    )
}
