import type { AssistantAnswer, AssistantStreamEvent } from '@evalune/contracts'
import { ApiError } from '@/lib/api'
import { postEventStream } from '@/lib/event-stream'

/**
 * Asks the teacher help assistant and streams its answer (POST /assistant/ask, decision G14). Calls `onDelta`
 * for each piece and resolves with the full answer. Throws ApiError like `api()`: before the stream (422, 429
 * with `retryAfterSeconds`, 503 AI_UNAVAILABLE, network) or when the stream ends with an error.
 */
export async function askAssistant(
  question: string,
  { onDelta, signal }: { onDelta: (text: string) => void; signal?: AbortSignal },
): Promise<AssistantAnswer> {
  for await (const { event, data } of postEventStream('/assistant/ask', { body: { question }, signal })) {
    const typed = { event, data } as AssistantStreamEvent
    if (typed.event === 'delta') onDelta(typed.data.text)
    else if (typed.event === 'done') return typed.data
    else if (typed.event === 'error') throw new ApiError(503, 'AI_UNAVAILABLE', typed.data.message)
  }
  throw new ApiError(503, 'AI_UNAVAILABLE', 'The assistant stopped before finishing. Try again.')
}

/** The sentence shown in the panel for a failed question. */
export function assistantErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.code === 'NETWORK_ERROR') return "Can't reach Evalune. Check your connection and try again."
  if (error.status === 503) return 'The assistant is unavailable right now. Try again in a few minutes.'
  if (error.status === 422) return error.fieldErrors.question?.[0] ?? error.message
  return error.message
}
