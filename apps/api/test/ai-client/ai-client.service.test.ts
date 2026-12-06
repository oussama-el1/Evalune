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

// ---- US-36: POST /similarity ----

it('sends answer texts and ids to /similarity and reads the pairs', async () => {
  const calls = stubFetch(() => Response.json({
    pairs: [{ answer_a_id: 'r1', answer_b_id: 'r2', embedding_score: 0.95, tfidf_score: 0.9, score: 0.935 }],
  }))
  const pairs = await new AiClientService(config).similarity('q1', [
    { answerId: 'r1', text: 'Light becomes sugar.' },
    { answerId: 'r2', text: 'Light turns into sugar.' },
  ], 0.8)
  assert.deepEqual(pairs, [{ answerAId: 'r1', answerBId: 'r2', score: 0.935 }])
  assert.equal(calls[0]!.url, 'http://ai.test:8000/similarity')
  assert.equal((calls[0]!.init!.headers as Record<string, string>).authorization, 'Bearer secret')
  assert.deepEqual(JSON.parse(String(calls[0]!.init!.body)), {
    question_id: 'q1',
    answers: [{ answer_id: 'r1', text: 'Light becomes sugar.' }, { answer_id: 'r2', text: 'Light turns into sugar.' }],
    threshold: 0.8,
  })
})

it('refuses a malformed similarity result and maps similarity errors like the others', async () => {
  const bad = [
    {},
    { pairs: [{ answer_a_id: 'r1', answer_b_id: 'r1', score: 0.9 }] },
    { pairs: [{ answer_a_id: 'r1', answer_b_id: 'r2', score: 'high' }] },
  ]
  for (const body of bad) {
    stubFetch(() => Response.json(body))
    await assert.rejects(new AiClientService(config).similarity('q1', [], 0.8), (error: unknown) =>
      error instanceof AiServiceError && error.kind === 'invalid_output')
  }
  for (const [status, kind] of [[503, 'unavailable'], [422, 'refused']] as const) {
    stubFetch(() => new Response('{}', { status }))
    await assert.rejects(new AiClientService(config).similarity('q1', [], 0.8), (error: unknown) =>
      error instanceof AiServiceError && error.kind === kind)
  }
})

it('streams a help answer from /ask with only the question, and keeps the source headings', async () => {
  const calls = stubFetch(() => sse(
    'event: sources\ndata: {"sources": [{"id": "a", "file": "f.md", "heading": "Grading", "score": 0.5}]}\n\n',
    'event: delta\ndata: {"text": "Open "}\n\n',
    'event: delta\ndata: {"text": "Grading."}\n\n',
    'event: done\ndata: {"answer": " Open Grading. ", "sources": [' +
      '{"id": "a", "file": "f.md", "heading": "Grading", "score": 0.5},' +
      '{"id": "b", "file": "f.md", "heading": "Grading", "score": 0.4},' +
      '{"id": "c", "file": "g.md", "heading": "Results", "score": 0.3}]}\n\n',
  ))
  const events = []
  for await (const event of new AiClientService(config).streamAsk('How do I grade?')) events.push(event)
  assert.deepEqual(events, [
    { event: 'delta', text: 'Open ' },
    { event: 'delta', text: 'Grading.' },
    { event: 'done', result: { answer: 'Open Grading.', sources: ['Grading', 'Results'] } },
  ])
  assert.equal(calls[0]!.url, 'http://ai.test:8000/ask')
  assert.deepEqual(JSON.parse(String(calls[0]!.init!.body)), { question: 'How do I grade?' })
  assert.equal((calls[0]!.init!.headers as Record<string, string>).accept, 'text/event-stream')
})

it('fails a help answer on an error event, an early end or an invalid result', async () => {
  const bodies: [string, string][] = [
    ['event: error\ndata: {"detail": "x"}\n\n', 'unavailable'],
    ['event: delta\ndata: {"text": "a"}\n\n', 'unavailable'],
    ['event: done\ndata: {"answer": "  ", "sources": []}\n\n', 'invalid_output'],
  ]
  for (const [body, kind] of bodies) {
    stubFetch(() => sse(body))
    await assert.rejects(async () => {
      for await (const _ of new AiClientService(config).streamAsk('How?')) { /* drain */ }
    }, (error: AiServiceError) => error.kind === kind)
  }
})
