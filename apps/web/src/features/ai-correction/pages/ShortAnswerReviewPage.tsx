import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Notice, Segmented } from '@evalune/ui'
import { ExamHeader } from '@/components/exam/ExamHeader'
import { LinkButton } from '@/components/LinkButton'
import { useToast } from '@/components/toast/ToastProvider'
import { ApiError } from '@/lib/api'
import { GradingSuggestionPanel, type SuggestionFailure } from '../components/GradingSuggestionPanel'
import { ScoreOverridePanel, scoreButtonsFor } from '../components/ScoreOverridePanel'
import { ShortAnswerQuestionPanel } from '../components/ShortAnswerQuestionPanel'
import { StudentAnswerPanel } from '../components/StudentAnswerPanel'
import { getAnswerGrading, getShortAnswerQueue, setFinalGrade, streamSuggestion } from '../grading-api'
import type { ShortAnswerGradingResponse, ShortAnswerQueueItem, ShortAnswerQueueResponse } from '../grading-types'
import '../styles/grading.css'

/** How often a suggestion is checked again while it can't be streamed (in the queue, or the AI is down). */
const POLL_MS = 5000
/** Wait before checking again when another stream already writes this answer's suggestion (409). */
const BUSY_RETRY_MS = 3000
const PAGE_SIZE = 100
/** Scores change only in these states (decision G8); elsewhere the page is read-only. */
const SCORE_CHANGE_STATUSES = new Set(['open', 'closed', 'in_review'])

/** Loads the whole queue (an exam has at most a few hundred short answers), in the server's order. */
async function loadQueue(examId: string, questionId?: string): Promise<ShortAnswerQueueResponse> {
    const first = await getShortAnswerQueue(examId, { questionId, limit: PAGE_SIZE })
    const items = [...first.items]
    while (items.length < first.total) {
        const next = await getShortAnswerQueue(examId, { questionId, limit: PAGE_SIZE, offset: items.length })
        if (next.items.length === 0) break
        items.push(...next.items)
    }
    // One question at a time: group by question, keeping the server's priority order inside each one.
    items.sort((a, b) => a.questionNumber - b.questionNumber)
    return { ...first, items }
}

/**
 * The next answer without a teacher's score: first in the same question (wrapping inside it), then in the
 * following questions; -1 when none is left.
 */
function nextToReview(items: ShortAnswerQueueItem[], from: number): number {
    const questionId = items[from]?.questionId
    const ungraded = (position: number) => items[position]!.confirmedAt === null
    for (let step = 1; step < items.length; step++) {
        const position = (from + step) % items.length
        if (items[position]!.questionId === questionId && ungraded(position)) return position
    }
    for (let step = 1; step < items.length; step++) {
        const position = (from + step) % items.length
        if (ungraded(position)) return position
    }
    return -1
}

/** Where the current question's answers start and end in the grouped queue. */
function questionRange(items: ShortAnswerQueueItem[], index: number): { first: number; last: number } {
    const questionId = items[index]?.questionId
    let first = index
    let last = index
    while (first > 0 && items[first - 1]!.questionId === questionId) first--
    while (last < items.length - 1 && items[last + 1]!.questionId === questionId) last++
    return { first, last }
}

/** The short questions in queue order, with how many of their answers have a score. */
function shortQuestions(items: ShortAnswerQueueItem[]) {
    const questions = new Map<string, { id: string; number: number; total: number; reviewed: number }>()
    for (const item of items) {
        const question = questions.get(item.questionId) ?? { id: item.questionId, number: item.questionNumber, total: 0, reviewed: 0 }
        question.total++
        if (item.confirmedAt !== null) question.reviewed++
        questions.set(item.questionId, question)
    }
    return [...questions.values()]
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
 * the AI suggestion (score, reason, confidence) and the teacher's final score.
 *
 * Opening an answer without a ready suggestion streams one at once (no click needed): the reason appears word by
 * word. Moving to another answer stops that stream. "Suggestion unavailable" shows only when the AI service fails
 * or is down; the AI-down state is not a separate page.
 */
export function ShortAnswerReviewPage() {
    const { examId } = useParams<{ examId: string }>()
    const [searchParams] = useSearchParams()
    const questionId = searchParams.get('questionId') ?? undefined

    const [queue, setQueue] = useState<ShortAnswerQueueResponse | null>(null)
    const [loadError, setLoadError] = useState<string | null>(null)
    const [index, setIndex] = useState(0)
    const [grading, setGrading] = useState<ShortAnswerGradingResponse | null>(null)
    /** The exam left Open / Closed / In review (e.g. results published): the server refuses every score change. */
    const scoresLocked = grading !== null && !SCORE_CHANGE_STATUSES.has(grading.exam.status)
    const [score, setScore] = useState<number | null>(null)
    const [comment, setComment] = useState('')
    const [streamingText, setStreamingText] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [failure, setFailure] = useState<SuggestionFailure | null>(null)
    const toast = useToast()
    /** The stream in progress, stopped when the teacher moves to another answer. */
    const streamRef = useRef<AbortController | null>(null)
    /** A retry planned after a rate limit (429) or a busy answer (409). */
    const retryTimerRef = useRef<number | null>(null)
    /** The answer this visit already asked the AI for automatically (once per visit, never in a loop). */
    const autoStartedRef = useRef<string | null>(null)

    const items = queue?.items ?? []
    const current: ShortAnswerQueueItem | undefined = items[index]
    const currentId = current?.answerId
    /** The answer on screen now: after a save, move on only if the teacher is still on the saved answer. */
    const currentIdRef = useRef(currentId)
    currentIdRef.current = currentId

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

    const stopStream = useCallback(() => {
        streamRef.current?.abort()
        streamRef.current = null
        if (retryTimerRef.current !== null) window.clearTimeout(retryTimerRef.current)
        retryTimerRef.current = null
        setStreamingText(null)
    }, [])

    // Stop any stream or planned retry when the page closes.
    useEffect(() => stopStream, [stopStream])

    // Load the current answer; reset the form to what is saved.
    useEffect(() => {
        if (!currentId) return
        const controller = new AbortController()
        stopStream()
        autoStartedRef.current = null
        setGrading(null)
        setSaveError(null)
        setFailure(null)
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
    }, [currentId, showGrading, stopStream])

    /**
     * Streams a new suggestion for one answer. Only an AI problem shows "unavailable": a stream stopped by
     * navigation is silent, a rate limit (429) or a busy answer (409) waits and tries again by itself.
     */
    const startStream = useCallback(async (answerId: string) => {
        stopStream()
        const controller = new AbortController()
        streamRef.current = controller
        const isCurrent = () => streamRef.current === controller && !controller.signal.aborted
        const retryLater = (ms: number, run: () => void) => {
            retryTimerRef.current = window.setTimeout(() => { retryTimerRef.current = null; run() }, ms)
        }
        setFailure(null)
        setStreamingText('')
        try {
            const saved = await streamSuggestion(answerId, {
                signal: controller.signal,
                onDelta: (text) => { if (isCurrent()) setStreamingText((previous) => (previous ?? '') + text) },
            })
            if (isCurrent()) showGrading(saved)
        } catch (error) {
            if (!isCurrent()) return // The teacher moved on: that answer keeps its previous suggestion.
            if (error instanceof ApiError && error.code === 'TOO_MANY_REQUESTS') {
                retryLater((error.retryAfterSeconds ?? 20) * 1000, () => void startStream(answerId))
            } else if (error instanceof ApiError && error.status === 409 && error.code === 'CONFLICT') {
                retryLater(BUSY_RETRY_MS, () => { getAnswerGrading(answerId).then(showGrading).catch(() => undefined) })
            } else if (error instanceof ApiError && error.status === 422) {
                setFailure({ message: `${error.message} Grade manually: nothing is lost.`, canRetry: false })
            } else {
                setFailure({ message: `${errorText(error)}`, canRetry: true })
                // The server saved the suggestion as failed (or left it as it was): show what it has.
                getAnswerGrading(answerId).then((data) => { if (!controller.signal.aborted) showGrading(data) }).catch(() => undefined)
            }
        } finally {
            if (streamRef.current === controller) {
                streamRef.current = null
                setStreamingText(null)
            }
        }
    }, [showGrading, stopStream])

    // Every answer without a ready suggestion gets one streamed as soon as it opens (once per visit).
    useEffect(() => {
        if (!grading || grading.answerId !== currentId) return
        if (grading.suggestion.status === 'ready' || !grading.aiAvailable) return
        // Never ask for a suggestion the server would refuse (exam no longer graded, or an answer the AI refused).
        if (!grading.canRequestSuggestion) return
        if (autoStartedRef.current === grading.answerId) return
        autoStartedRef.current = grading.answerId
        void startStream(grading.answerId)
    }, [grading, currentId, startStream])

    // While the AI is down (or a suggestion sits in the queue), check again: suggestions return automatically.
    const waiting = !!grading && grading.suggestion.status !== 'ready' && streamingText === null &&
        (!grading.aiAvailable || grading.suggestion.status === 'pending') && failure === null
    useEffect(() => {
        if (!waiting || !currentId) return
        const timer = window.setTimeout(() => {
            getAnswerGrading(currentId).then(showGrading).catch(() => undefined)
        }, POLL_MS)
        return () => window.clearTimeout(timer)
    }, [waiting, currentId, grading, showGrading])

    async function save(value: number, how: 'accepted' | 'saved') {
        if (!grading) return
        const savedIndex = index
        setSaving(true)
        setSaveError(null)
        try {
            const saved = await setFinalGrade(grading.answerId, { score: value, comment: comment.trim() || null })
            showGrading(saved)
            setScore(saved.finalScore)
            toast.show({
                tone: 'success',
                title: `${saved.student.name}: ${saved.finalScore}/${saved.question.points}`,
                body: how === 'accepted' ? 'Suggestion accepted' : 'Grade saved',
            })
            if (currentIdRef.current === saved.answerId) moveToNextToReview(savedIndex)
        } catch (error) {
            setSaveError(errorText(error))
        } finally {
            setSaving(false)
        }
    }

    /** Design: after each grade the next answer opens. Answers already graded are skipped. */
    function moveToNextToReview(from: number) {
        const next = nextToReview(items, from)
        if (next !== -1) {
            setIndex(next)
            return
        }
        toast.show({
            tone: 'success',
            title: 'All answers reviewed',
            body: `${items.length} of ${items.length} short answers have a score.`,
            action: { label: 'Back to grading', to: `/teacher/exams/${examId}/grading` },
        })
    }

    function accept() {
        if (scoresLocked) return
        if (grading?.suggestion.status !== 'ready' || grading.suggestion.score === null) return
        setScore(grading.suggestion.score)
        void save(grading.suggestion.score, 'accepted')
    }

    function saveScore() {
        if (!scoresLocked && score !== null) void save(score, 'saved')
    }

    function retry() {
        if (grading?.canRequestSuggestion) void startStream(grading.answerId)
    }

    // Keyboard shortcuts of the design: a = accept, 0–9 = score (whole-point buttons), ← / → = previous / next.
    // Enter saves the chosen score, except on a button or link, where Enter already clicks.
    const scoreKeys = grading && !scoresLocked ? scoreButtonsFor(grading.question.points) : null
    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            const target = event.target as HTMLElement
            if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || event.metaKey || event.ctrlKey || event.altKey) return
            const busy = saving || streamingText !== null
            // Arrows inside a radio group (question switcher, score buttons) move that group's choice.
            const inRadioGroup = target.closest('[role="radiogroup"]') !== null
            if (inRadioGroup && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) return
            if (event.key === 'ArrowRight') setIndex((value) => Math.min(questionRange(items, value).last, value + 1))
            else if (event.key === 'ArrowLeft') setIndex((value) => Math.max(questionRange(items, value).first, value - 1))
            else if (event.key === 'a' && !busy && !event.repeat) accept()
            else if (/^[0-9]$/.test(event.key) && scoreKeys?.includes(Number(event.key))) setScore(Number(event.key))
            else if (event.key === 'Enter' && scoreKeys && !busy && !event.repeat && target.tagName !== 'BUTTON' && target.tagName !== 'A') saveScore()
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

    const range = questionRange(items, index)
    const inQuestion = items.slice(range.first, range.last + 1)
    const reviewedCount = inQuestion.filter((item) => item.confirmedAt !== null).length
    const questions = shortQuestions(items)

    /** Opens a question at its first answer without a score, else at its first answer. */
    function openQuestion(questionId: string) {
        const first = items.findIndex((item) => item.questionId === questionId)
        const ungraded = items.findIndex((item) => item.questionId === questionId && item.confirmedAt === null)
        setIndex(ungraded !== -1 ? ungraded : first)
    }
    const hasSuggestion = grading?.suggestion.status === 'ready' && grading.suggestion.score !== null

    return (
        <>
            <ExamHeader exam={queue.exam} active="grading" />

            {questions.length > 1 && current && (
                <Segmented label="Short-answer question" className="mb-4" value={current.questionId} onChange={openQuestion}
                    options={questions.map((question) => ({
                        value: question.id,
                        label: `Q${question.number} · ${question.reviewed}/${question.total}`,
                    }))} />
            )}

            {scoresLocked && (
                <div className="mb-4">
                    <Notice tone="info" title="Scores can no longer change">
                        This exam is no longer being graded, so these answers are shown for reference only.
                    </Notice>
                </div>
            )}

            {!grading ? (
                <p>Loading answer...</p>
            ) : (
                <div className="short-answer-review-layout">
                    <div className="short-answer-review-layout__main">
                        <ShortAnswerQuestionPanel question={grading.question} />
                        <StudentAnswerPanel
                            grading={grading}
                            answerNumber={index - range.first + 1}
                            totalAnswers={inQuestion.length}
                            reviewedAnswers={reviewedCount}
                            isFirstAnswer={index === range.first}
                            isLastAnswer={index === range.last}
                            onPrevious={() => setIndex(index - 1)}
                            onNext={() => setIndex(index + 1)}
                        />
                    </div>

                    <aside className="short-answer-review-layout__sidebar">
                        <GradingSuggestionPanel
                            answerId={grading.answerId}
                            suggestion={grading.suggestion}
                            aiAvailable={grading.aiAvailable}
                            canRequest={grading.canRequestSuggestion}
                            scoresLocked={scoresLocked}
                            maxPoints={grading.question.points}
                            streamingText={streamingText}
                            failure={failure}
                            busy={saving || streamingText !== null}
                            onAccept={accept}
                            onRetry={retry}
                        />

                        <ScoreOverridePanel
                            title={hasSuggestion ? 'Override' : 'Score'}
                            maxPoints={grading.question.points}
                            score={score}
                            comment={comment}
                            onScoreChange={setScore}
                            onCommentChange={setComment}
                            onSave={saveScore}
                            saving={saving}
                            readOnly={scoresLocked}
                            error={saveError}
                        />

                        <p className="short-answer-review__shortcuts">
                            Shortcuts: {scoresLocked ? '' : 'A accept · '}{scoreKeys ? `0–${scoreKeys.at(-1)} score · Enter save · ` : ''}← → navigate
                        </p>
                    </aside>
                </div>
            )}
        </>
    )
}
