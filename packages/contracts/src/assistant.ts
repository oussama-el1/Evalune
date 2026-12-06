// Teacher help assistant (Member 3). POST /assistant/ask streams an answer from the AI service's /ask (decision G14).

/** A teacher may ask at most this many questions per minute (server-side, per teacher). */
export const ASSISTANT_QUESTIONS_PER_MINUTE = 5
/** The AI service's own limit for a question. */
export const ASSISTANT_QUESTION_MAX_LENGTH = 500

export interface AskAssistantRequest {
  question: string
}

export interface AssistantAnswer {
  answer: string
  /** Headings of the help passages the answer is based on; empty when none matched. */
  sources: string[]
}

/**
 * The events of POST /assistant/ask (`text/event-stream`). `delta` pieces arrive first, then one `done`
 * or one `error`. After `error`, discard the pieces that arrived: the answer is incomplete.
 */
export type AssistantStreamEvent =
  | { event: 'delta'; data: { text: string } }
  | { event: 'done'; data: AssistantAnswer }
  | { event: 'error'; data: { code: string; message: string } }
