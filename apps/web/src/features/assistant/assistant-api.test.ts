import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import { askAssistant, assistantErrorMessage } from './assistant-api'

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

/** A response whose body arrives in the given chunks, like a real stream. */
function streamed(chunks: string[], init: ResponseInit = {}): Response {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' }, ...init })
}

describe('askAssistant', () => {
  it('posts the question and streams the pieces, even split across chunks', async () => {
    const fetchMock = vi.fn(async () => streamed([
      'event: delta\ndata: {"text":"Open "}\n',
      '\nevent: delta\r\ndata: {"text":"Grading."}\r\n\r\n',
      'event: done\ndata: {"answer":"Open Grading.","sources":["Reviewing short answers"]}\n\n',
    ]))
    globalThis.fetch = fetchMock as unknown as typeof fetch
    const pieces: string[] = []
    const answer = await askAssistant('How do I grade?', { onDelta: (text) => pieces.push(text) })

    expect(pieces).toEqual(['Open ', 'Grading.'])
    expect(answer).toEqual({ answer: 'Open Grading.', sources: ['Reviewing short answers'] })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/assistant/ask')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ question: 'How do I grade?' }))
    expect(init.headers).toMatchObject({ Accept: 'text/event-stream', 'Content-Type': 'application/json' })
  })

  it('turns a 429 into an ApiError with the seconds to wait', async () => {
    globalThis.fetch = vi.fn(async () => new Response(
      JSON.stringify({ code: 'TOO_MANY_REQUESTS', message: 'You can ask 5 questions per minute. Wait a moment and try again.' }),
      { status: 429, headers: { 'Retry-After': '37' } },
    )) as unknown as typeof fetch
    const error = await askAssistant('Hi?', { onDelta: () => undefined }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterSeconds: 37 })
  })

  it('fails on an error event or a stream that ends early', async () => {
    for (const chunks of [
      ['event: delta\ndata: {"text":"a"}\n\nevent: error\ndata: {"code":"AI_UNAVAILABLE","message":"Stopped."}\n\n'],
      ['event: delta\ndata: {"text":"a"}\n\n'],
    ]) {
      globalThis.fetch = vi.fn(async () => streamed(chunks)) as unknown as typeof fetch
      await expect(askAssistant('Hi?', { onDelta: () => undefined })).rejects.toMatchObject({ status: 503, code: 'AI_UNAVAILABLE' })
    }
  })

  it('reports a network failure, and lets an abort through untouched', async () => {
    globalThis.fetch = vi.fn(async () => { throw new TypeError('Failed to fetch') }) as unknown as typeof fetch
    const error = await askAssistant('Hi?', { onDelta: () => undefined }).catch((caught: unknown) => caught)
    expect(assistantErrorMessage(error)).toMatch(/Check your connection/)

    globalThis.fetch = vi.fn(async () => { throw new DOMException('Aborted', 'AbortError') }) as unknown as typeof fetch
    await expect(askAssistant('Hi?', { onDelta: () => undefined })).rejects.toMatchObject({ name: 'AbortError' })
  })
})
