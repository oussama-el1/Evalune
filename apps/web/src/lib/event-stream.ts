import { errorFromAnswer, networkError, parseJson } from './api'

export interface StreamEvent {
  event: string
  data: unknown
}

/**
 * POSTs to an API route that answers `text/event-stream` and yields its `event:` / `data:` blocks as they arrive
 * (`data` parsed as JSON; a block without valid JSON is skipped). Before the stream, throws ApiError like `api()`
 * (4xx, 5xx, network error); an abort rethrows the AbortError. The caller decides what each event means.
 */
export async function* postEventStream(
  path: string,
  { body, signal }: { body?: unknown; signal?: AbortSignal } = {},
): AsyncGenerator<StreamEvent> {
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: body === undefined
        ? { Accept: 'text/event-stream' }
        : { Accept: 'text/event-stream', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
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
  try {
    let buffer = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (value) buffer += value.replace(/\r\n/g, '\n')
      let end: number
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const event = parseBlock(buffer.slice(0, end))
        buffer = buffer.slice(end + 2)
        if (event) yield event
      }
      if (done) return
    }
  } finally {
    // The caller stopped early (a final event, an error, an abort): release the connection.
    reader.cancel().catch(() => undefined)
  }
}

function parseBlock(block: string): StreamEvent | null {
  const event = /^event: ?(.*)$/m.exec(block)?.[1]?.trim() ?? 'message'
  const data = parseJson(block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n'))
  return data === undefined ? null : { event, data }
}
