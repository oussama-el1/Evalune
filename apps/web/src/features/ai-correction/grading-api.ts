import type {
    CorrectAnswerKeyRequest,
    GradingOverviewResponse,
    QcmSummaryResponse,
    RegradeQcmResponse,
    SetFinalGradeRequest,
    ShortAnswerGradingResponse,
    ShortAnswerQueueQuery,
    ShortAnswerQueueResponse,
    SimilarAnswerPair,
    SimilarAnswersResponse,
    SimilarAnswersStatusFilter,
    SimilarityDecisionRequest,
    SuggestionStreamEvent,
} from '@evalune/contracts'
import { ApiError, api, errorFromAnswer, networkError, parseJson } from '@/lib/api'
import type { GradingExamSummary } from './grading-types'

export function getGradingExams(): Promise<GradingExamSummary[]> {
    return api<GradingExamSummary[]>('/grading/exams')
}

export function getGradingOverview(examId: string): Promise<GradingOverviewResponse> {
    return api<GradingOverviewResponse>(`/exams/${examId}/grading`)
}

export function getQcmSummary(examId: string): Promise<QcmSummaryResponse> {
    return api<QcmSummaryResponse>(`/exams/${examId}/grading/qcm`)
}

/** Corrects one question's key and regrades its answers (501 until the key update ships, decision G4). */
export function correctAnswerKey(
    questionId: string,
    examId: string,
    correctOptionIds: string[],
    reason: string,
): Promise<RegradeQcmResponse> {
    const body: CorrectAnswerKeyRequest = { examId, correctOptionIds, reason }
    return api<RegradeQcmResponse>(`/questions/${questionId}/answer-key`, { method: 'PATCH', body })
}

export function regradeQcm(examId: string): Promise<RegradeQcmResponse> {
    return api<RegradeQcmResponse>(`/exams/${examId}/grading/qcm/regrade`, { method: 'POST' })
}

// ---- US-35: short answers ----

export function getShortAnswerQueue(examId: string, query: ShortAnswerQueueQuery = {}): Promise<ShortAnswerQueueResponse> {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
        if (value !== undefined) params.set(key, String(value))
    }
    const search = params.size > 0 ? `?${params}` : ''
    return api<ShortAnswerQueueResponse>(`/exams/${examId}/grading/short-answers${search}`)
}

export function getAnswerGrading(answerId: string, signal?: AbortSignal): Promise<ShortAnswerGradingResponse> {
    return api<ShortAnswerGradingResponse>(`/answers/${answerId}/grading`, { signal })
}

/** Queues a new AI suggestion; the answer comes back with `suggestion.status = pending`. */
export function requestSuggestion(answerId: string): Promise<ShortAnswerGradingResponse> {
    return api<ShortAnswerGradingResponse>(`/answers/${answerId}/suggestion`, { method: 'POST' })
}

/** Accepts the suggestion (send its score) or saves the teacher's own score. */
export function setFinalGrade(answerId: string, body: SetFinalGradeRequest): Promise<ShortAnswerGradingResponse> {
    return api<ShortAnswerGradingResponse>(`/answers/${answerId}/final-grade`, { method: 'PUT', body })
}

/**
 * Asks the AI again and streams its reason (features.md: "streamed word by word"). Calls `onDelta` for each
 * piece and resolves with the saved grading. Throws ApiError like `api()`: before the stream (403, 409, 429,
 * 503 AI_UNAVAILABLE) or when the stream ends with an error (the suggestion is then `failed`).
 */
export async function streamSuggestion(
    answerId: string,
    { onDelta, signal }: { onDelta: (text: string) => void; signal?: AbortSignal },
): Promise<ShortAnswerGradingResponse> {
    const path = `/answers/${answerId}/suggestion`
    let response: Response
    try {
        response = await fetch(`/api/v1${path}`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { Accept: 'text/event-stream' },
            ...(signal && { signal }),
        })
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        throw networkError()
    }
    if (!response.ok || !response.body) {
        throw errorFromAnswer(path, response.status, parseJson(await response.text()), response.headers.get('Retry-After'))
    }

    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let buffer = ''
    for (;;) {
        const { value, done } = await reader.read()
        if (value) buffer += value.replace(/\r\n/g, '\n')
        let end: number
        while ((end = buffer.indexOf('\n\n')) !== -1) {
            const event = parseEvent(buffer.slice(0, end))
            buffer = buffer.slice(end + 2)
            if (!event) continue
            if (event.event === 'delta') onDelta(event.data.text)
            else if (event.event === 'done') return event.data
            else throw streamError(event.data)
        }
        if (done) break
    }
    throw new ApiError(503, 'AI_UNAVAILABLE', 'The AI stopped before finishing. Try again or grade by hand.')
}

/** A refused answer is final (422, grade by hand); anything else means the AI failed (503, try again). */
function streamError({ code, message }: { code: string; message: string }): ApiError {
    if (code === 'AI_REFUSED') return new ApiError(422, 'AI_REFUSED', message)
    return new ApiError(503, 'AI_UNAVAILABLE', message)
}

function parseEvent(block: string): SuggestionStreamEvent | null {
    const event = /^event: ?(.*)$/m.exec(block)?.[1]?.trim()
    const data = parseJson(block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n'))
    if ((event === 'delta' || event === 'done' || event === 'error') && data) return { event, data } as SuggestionStreamEvent
    return null
}

// ---- US-36: similar answers ----

export function getSimilarAnswers(
    examId: string,
    status: SimilarAnswersStatusFilter = 'open',
    signal?: AbortSignal,
): Promise<SimilarAnswersResponse> {
    return api<SimilarAnswersResponse>(`/exams/${examId}/similar-answers?status=${status}`, { signal })
}

/** Queues a check of every short question (202); the pairs arrive when it is done. */
export function checkSimilarAnswers(examId: string): Promise<SimilarAnswersResponse> {
    return api<SimilarAnswersResponse>(`/exams/${examId}/similar-answers/check`, { method: 'POST' })
}

export function dismissSimilarityPair(pairId: string, body: SimilarityDecisionRequest = {}): Promise<SimilarAnswerPair> {
    return api<SimilarAnswerPair>(`/similarity-pairs/${pairId}/dismiss`, { method: 'POST', body })
}

/** Opens an integrity case (501 until Member 4's IntegrityService.openCase exists, decision S5). */
export function escalateSimilarityPair(pairId: string, body: SimilarityDecisionRequest = {}): Promise<SimilarAnswerPair> {
    return api<SimilarAnswerPair>(`/similarity-pairs/${pairId}/escalate`, { method: 'POST', body })
}
