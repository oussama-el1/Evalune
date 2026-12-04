import 'reflect-metadata'
import assert from 'node:assert/strict'
import { afterEach, it } from 'node:test'
import type { ConfigService } from '@nestjs/config'
import { AiClientService, AiServiceError, type ShortScoreInput } from '../../src/modules/ai-client/ai-client.service'

const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

const config = { get: (key: string) => ({ AI_SERVICE_URL: 'http://ai.test:8000/', AI_SERVICE_TOKEN: 'secret' })[key] } as ConfigService
const input: ShortScoreInput = {
  question: 'Explain photosynthesis.',
  referenceAnswer: 'Light to sugar.',
  studentAnswer: 'Plants use light.',
  gradingNotes: null,
  maxScore: 4,
}

function stubFetch(answer: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init })
    return answer(String(url), init)
  }) as typeof fetch
  return calls
}

const sse = (...blocks: string[]) => new Response(blocks.join(''), { headers: { 'content-type': 'text/event-stream' } })

it('sends the question to /score-short with the service secret and reads the suggestion', async () => {
  const calls = stubFetch(() => Response.json({ suggested_score: 3, reason: ' Good. ', confidence: 1.3 }))
  const result = await new AiClientService(config).scoreShort(input)
  assert.deepEqual(result, { suggestedScore: 3, reason: 'Good.', confidence: 1 })
  assert.equal(calls[0]!.url, 'http://ai.test:8000/score-short')
  const headers = calls[0]!.init!.headers as Record<string, string>
  assert.equal(headers.authorization, 'Bearer secret')
  assert.deepEqual(JSON.parse(String(calls[0]!.init!.body)), {
    question: 'Explain photosynthesis.',
    reference_answer: 'Light to sugar.',
    student_answer: 'Plants use light.',
    grading_notes: null,
    max_score: 4,
  })
})

it('turns AI service errors into error kinds', async () => {
  const cases: [number | 'network', string, boolean][] = [
    [503, 'unavailable', true],
    [401, 'unavailable', true],
    [502, 'invalid_output', true],
    [422, 'refused', false],
    ['network', 'unavailable', true],
  ]
  for (const [status, kind, retryable] of cases) {
    stubFetch(() => {
      if (status === 'network') throw new TypeError('fetch failed')
      return new Response('{}', { status })
    })
    await assert.rejects(new AiClientService(config).scoreShort(input), (error: unknown) => {
      assert.ok(error instanceof AiServiceError)
      assert.equal(error.kind, kind)
      assert.equal(error.retryable, retryable)
      return true
    })
  }
  stubFetch(() => Response.json({ suggested_score: 'high', reason: 'x', confidence: 0.5 }))
  await assert.rejects(new AiClientService(config).scoreShort(input), (error: AiServiceError) => error.kind === 'invalid_output')
})

it('streams the reason, even when events are split across chunks', async () => {
  stubFetch(() => sse(
    'event: delta\ndata: {"text": "Mentions "}\n\n',
    'event: delta\r\ndata: {"text": "light."}\r\n\r\n',
    'event: done\ndata: {"suggested_score": 2, "reason": "Mentions light.", "confidence": 0.7}\n\n',
  ))
  const events = []
  for await (const event of new AiClientService(config).streamShortScore(input)) events.push(event)
  assert.deepEqual(events, [
    { event: 'delta', text: 'Mentions ' },
    { event: 'delta', text: 'light.' },
    { event: 'done', result: { suggestedScore: 2, reason: 'Mentions light.', confidence: 0.7 } },
  ])
})

it('fails the stream on an error event or a stream that ends early', async () => {
  for (const body of ['event: error\ndata: {"detail": "x"}\n\n', 'event: delta\ndata: {"text": "a"}\n\n']) {
    stubFetch(() => sse(body))
    await assert.rejects(async () => {
      for await (const _ of new AiClientService(config).streamShortScore(input)) { /* drain */ }
    }, (error: AiServiceError) => error.kind === 'unavailable')
  }
})

it('reports health from /health and remembers it for a while', async () => {
  let status = 200
  const calls = stubFetch(() => new Response('{}', { status }))
  const client = new AiClientService(config)
  assert.equal(await client.health(), true)
  status = 503
  assert.equal(await client.health(), true, 'cached')
  assert.equal(calls.length, 1)
  assert.equal(await new AiClientService(config).health(), false)
  stubFetch(() => { throw new TypeError('fetch failed') })
  assert.equal(await new AiClientService(config).health(), false)
})
