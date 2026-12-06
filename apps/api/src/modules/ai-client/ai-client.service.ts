// Owner: Member 3
import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

/** What the AI service needs to suggest a score (docs/api/ai-service.md, POST /score-short). */
export interface ShortScoreInput {
  question: string
  referenceAnswer: string
  studentAnswer: string
  gradingNotes: string | null
  maxScore: number
}

export interface ShortScoreResult {
  suggestedScore: number
  reason: string
  /** 0 to 1. */
  confidence: number
}

/** One answer sent to POST /similarity. `answerId` is a random id made for this call (G7), not ours. */
export interface SimilarityAnswerInput {
  answerId: string
  text: string
}

export interface SimilarityPairResult {
  /** Sorted by the AI service: answerAId < answerBId as strings. */
  answerAId: string
  answerBId: string
  /** 0 to 1: 0.7 × meaning + 0.3 × wording. */
  score: number
}

export type ShortScoreEvent =
  | { event: 'delta'; text: string }
  | { event: 'done'; result: ShortScoreResult }

export interface AskResult {
  answer: string
  /** Headings of the help passages used, best first. */
  sources: string[]
}

export type AskEvent =
  | { event: 'delta'; text: string }
  | { event: 'done'; result: AskResult }

/**
 * - `unavailable`: not configured, busy, OpenAI unreachable, timed out, or the shared secret is wrong. Retry later.
 * - `invalid_output`: the model's answer was invalid or cut short. Retry.
 * - `refused`: the answer looks like instructions to the model (POSSIBLE_PROMPT_INJECTION). Never retry: the
 *   teacher grades it by hand.
 */
export type AiErrorKind = 'unavailable' | 'invalid_output' | 'refused'

export class AiServiceError extends Error {
  constructor(readonly kind: AiErrorKind, message: string) {
    super(message)
    this.name = 'AiServiceError'
  }

  get retryable(): boolean {
    return this.kind !== 'refused'
  }
}

/** The AI service stops a call after 90 s; we wait a little longer so its own 503 reaches us. */
const REQUEST_TIMEOUT_MS = 95_000
const HEALTH_TIMEOUT_MS = 3_000
const HEALTH_CACHE_MS = 15_000

/**
 * HTTP client for the internal Python AI service (decision G7). Grading and the teacher help assistant use it.
 * Nothing that identifies a person is sent: only the question, reference, notes and answer texts
 * (with random ids for /similarity), or the teacher's help question.
 */
@Injectable()
export class AiClientService {
  private readonly logger = new Logger(AiClientService.name)
  private readonly baseUrl: string
  private readonly token: string
  private healthCache: { available: boolean; checkedAt: number } | null = null

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('AI_SERVICE_URL') ?? 'http://ai:8000').replace(/\/+$/, '')
    this.token = config.get<string>('AI_SERVICE_TOKEN') ?? ''
  }

  /** POST /score-short, waiting for the whole answer. Used by the queue worker. */
  async scoreShort(input: ShortScoreInput, signal?: AbortSignal): Promise<ShortScoreResult> {
    const response = await this.post('/score-short', scoreShortBody(input), 'application/json', signal)
    return parseResult(await response.json().catch(() => null))
  }

  /**
   * POST /similarity (US-36): pairs of answers to one question scoring at least `threshold`, highest first.
   * The service takes 2 to 100 answers and 50,000 characters per call; the caller splits bigger sets.
   */
  async similarity(
    questionId: string,
    answers: SimilarityAnswerInput[],
    threshold: number,
    signal?: AbortSignal,
  ): Promise<SimilarityPairResult[]> {
    const response = await this.post('/similarity', {
      question_id: questionId,
      answers: answers.map((answer) => ({ answer_id: answer.answerId, text: answer.text })),
      threshold,
    }, 'application/json', signal)
    return parseSimilarity(await response.json().catch(() => null))
  }

  /** POST /score-short with `Accept: text/event-stream`: the reason arrives piece by piece. */
  async *streamShortScore(input: ShortScoreInput, signal?: AbortSignal): AsyncGenerator<ShortScoreEvent> {
    const response = await this.post('/score-short', scoreShortBody(input), 'text/event-stream', signal)
    if (!response.body) throw new AiServiceError('unavailable', 'The AI service sent no stream.')
    for await (const { event, data } of readServerSentEvents(response.body)) {
      if (event === 'delta') {
        const text = (data as { text?: unknown } | null)?.text
        if (typeof text === 'string') yield { event: 'delta', text }
      } else if (event === 'done') {
        yield { event: 'done', result: parseResult(data) }
        return
      } else if (event === 'error') {
        throw new AiServiceError('unavailable', 'The AI stopped while writing its reason.')
      }
    }
    throw new AiServiceError('unavailable', 'The AI stream ended before its result.')
  }

  /**
   * POST /ask with `Accept: text/event-stream`: a teacher's question about using Evalune, answered from the
   * help pages in apps/ai/knowledge/ (decision G7). Only the question text is sent.
   */
  async *streamAsk(question: string, signal?: AbortSignal): AsyncGenerator<AskEvent> {
    const response = await this.post('/ask', { question }, 'text/event-stream', signal)
    if (!response.body) throw new AiServiceError('unavailable', 'The AI service sent no stream.')
    for await (const { event, data } of readServerSentEvents(response.body)) {
      if (event === 'delta') {
        const text = (data as { text?: unknown } | null)?.text
        if (typeof text === 'string') yield { event: 'delta', text }
      } else if (event === 'done') {
        yield { event: 'done', result: parseAskResult(data) }
        return
      } else if (event === 'error') {
        throw new AiServiceError('unavailable', 'The AI stopped while writing its answer.')
      }
      // `sources` arrives first; the same list comes again in `done`.
    }
    throw new AiServiceError('unavailable', 'The AI stream ended before its answer.')
  }

  /** GET /health, remembered for 15 s: the pages show "AI unavailable" from it. Never throws. */
  async health(): Promise<boolean> {
    const now = Date.now()
    if (this.healthCache && now - this.healthCache.checkedAt < HEALTH_CACHE_MS) return this.healthCache.available
    let available = false
    try {
      const response = await fetch(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) })
      available = response.ok
    } catch {
      available = false
    }
    this.healthCache = { available, checkedAt: now }
    return available
  }

  private async post(path: string, body: Record<string, unknown>, accept: string, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    let response: Response
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json', accept },
        body: JSON.stringify(body),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      })
    } catch (error) {
      if (signal?.aborted) throw error
      this.logger.warn(`AI service unreachable: ${error instanceof Error ? error.name : String(error)}`)
      throw new AiServiceError('unavailable', 'The AI service could not be reached.')
    }
    if (response.ok) {
      this.healthCache = { available: true, checkedAt: Date.now() }
      return response
    }
    await response.body?.cancel().catch(() => undefined)
    if (response.status === 422) throw new AiServiceError('refused', 'The AI service refused this request.')
    if (response.status === 502) throw new AiServiceError('invalid_output', 'The AI returned an invalid suggestion.')
    if (response.status === 401) this.logger.error('The AI service refused AI_SERVICE_TOKEN; check both containers.')
    if (response.status === 503 || response.status === 401) this.healthCache = { available: false, checkedAt: Date.now() }
    throw new AiServiceError('unavailable', `The AI service answered ${response.status}.`)
  }
}

function scoreShortBody(input: ShortScoreInput): Record<string, unknown> {
  return {
    question: input.question,
    reference_answer: input.referenceAnswer,
    student_answer: input.studentAnswer,
    grading_notes: input.gradingNotes,
    max_score: input.maxScore,
  }
}

function parseSimilarity(body: unknown): SimilarityPairResult[] {
  const pairs = (body as { pairs?: unknown } | null)?.pairs
  if (!Array.isArray(pairs)) throw new AiServiceError('invalid_output', 'The AI returned an invalid similarity result.')
  return pairs.map((pair: unknown) => {
    const { answer_a_id, answer_b_id, score } = (pair ?? {}) as Record<string, unknown>
    if (
      typeof answer_a_id !== 'string' || typeof answer_b_id !== 'string' || answer_a_id === answer_b_id ||
      typeof score !== 'number' || !Number.isFinite(score)
    ) {
      throw new AiServiceError('invalid_output', 'The AI returned an invalid similarity result.')
    }
    return { answerAId: answer_a_id, answerBId: answer_b_id, score: Math.min(1, Math.max(0, score)) }
  })
}

function parseAskResult(body: unknown): AskResult {
  const { answer, sources } = (body ?? {}) as Record<string, unknown>
  if (typeof answer !== 'string' || answer.trim() === '' || !Array.isArray(sources)) {
    throw new AiServiceError('invalid_output', 'The AI returned an invalid answer.')
  }
  const headings = sources
    .map((source: unknown) => (source as { heading?: unknown } | null)?.heading)
    .filter((heading): heading is string => typeof heading === 'string' && heading.trim() !== '')
  return { answer: answer.trim(), sources: [...new Set(headings.map((heading) => heading.trim()))] }
}

function parseResult(body: unknown): ShortScoreResult {
  const { suggested_score, reason, confidence } = (body ?? {}) as Record<string, unknown>
  if (
    typeof suggested_score !== 'number' || !Number.isFinite(suggested_score) ||
    typeof reason !== 'string' || reason.trim() === '' ||
    typeof confidence !== 'number' || !Number.isFinite(confidence)
  ) {
    throw new AiServiceError('invalid_output', 'The AI returned an invalid suggestion.')
  }
  return {
    suggestedScore: suggested_score,
    reason: reason.trim(),
    confidence: Math.min(1, Math.max(0, confidence)),
  }
}

/** Reads `event:` / `data:` blocks separated by a blank line (the format the AI service sends). */
export async function* readServerSentEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<{ event: string; data: unknown }> {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true }).replace(/\r\n/g, '\n')
    let end: number
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const block = buffer.slice(0, end)
      buffer = buffer.slice(end + 2)
      const parsed = parseBlock(block)
      if (parsed) yield parsed
    }
  }
  const last = parseBlock(buffer + decoder.decode())
  if (last) yield last
}

function parseBlock(block: string): { event: string; data: unknown } | null {
  let event = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trimStart())
  }
  if (data.length === 0) return null
  try {
    return { event, data: JSON.parse(data.join('\n')) }
  } catch {
    return null
  }
}
