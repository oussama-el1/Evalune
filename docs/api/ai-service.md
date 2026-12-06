# Internal AI service

A Python FastAPI service in `apps/ai/`, owned by Member 3. It runs in the `ai` container. Only the
NestJS `ai-client` module calls it, through `AI_SERVICE_URL`. The browser never calls it. It does not read
imported files: the browser reads CSV and template DOCX files (decisions IM1, IM5).

## Principles

- The models are OpenAI's, called through its API (decision G7): `OPENAI_MODEL` writes text,
  `OPENAI_EMBEDDING_MODEL` turns text into vectors. No name, email or account id is sent, and calls ask
  OpenAI not to store them (`store: false`). `OPENAI_BASE_URL` can point the same code to another
  OpenAI-compatible provider for local testing (Gemini's free tier, with test data only: Google may use
  and read what it receives).
- Calls go through a Redis queue with time limits and retries (`ai-client`). When the service is down,
  QCM grading still works, AI jobs wait in the queue, and the interface shows that AI is unavailable.
- AI output is a suggestion. The teacher confirms every score before anything is published.
- The short-answer reason is streamed to the teacher (required by the LLM module), with a rate limit
  per user. The rate limit, user permissions and saved results belong to NestJS.
- Without `OPENAI_API_KEY` or `AI_SERVICE_TOKEN` the service still starts: `/health` and every feature
  route answer `503` until both are set.

## Calling it

Every route except `/health` needs the shared secret: `Authorization: Bearer <AI_SERVICE_TOKEN>`
(at least 32 characters, the same value in the `ai` and `api` containers). A missing or wrong secret
gets `401`. At most four AI calls run at once; a fifth gets `503` with `Retry-After: 2`. A call stops
after 90 seconds.

| Status | When |
| --- | --- |
| `401` | Missing or wrong service secret |
| `422` | The body breaks the rules below, or the answer looks like instructions to the model (`POSSIBLE_PROMPT_INJECTION`, the teacher grades it by hand) |
| `502` | The model's output was invalid or cut short (for example a score above the maximum) |
| `503` | Not configured, busy, OpenAI unreachable, or timed out |

## Routes

| Method | Route | Input | Output | Source |
| --- | --- | --- | --- | --- |
| `POST` | `/score-short` | Question, reference answer, student answer, grading notes, maximum score | Suggested score, one-line reason, confidence | Specification |
| `POST` | `/similarity` | All short answers of one question | Pairs of answers with a similarity score | Specification |
| `POST` | `/ask` | A teacher's question about using Evalune | Answer and the help passages it used (RAG) | Decision G7 |
| `GET` | `/health` | None | `200 {"status":"ok"}` when configured, else `503` ("AI is down" screens) | Route inventory |

### `POST /score-short`

Request (unknown fields are refused):

| Field | Type | Rule |
| --- | --- | --- |
| `question` | string | 1 to 5,000 characters, not blank |
| `reference_answer` | string | 1 to 10,000 characters, not blank |
| `student_answer` | string | Up to 10,000 characters. Blank gives score 0 without calling the model |
| `grading_notes` | string or null | Up to 5,000 characters |
| `max_score` | number | Above 0, at most 9,999.99 (a question's points) |

Response: `suggested_score` (0 to `max_score`), `reason` (1 to 500 characters), `confidence` (0 to 1,
the model's own estimate, not a measured accuracy).

### `POST /similarity`

Request: `question_id` (uuid), `answers` (2 to 100 items of `answer_id` uuid and `text` 1 to 10,000
characters, ids unique, 50,000 characters in total), `threshold` (0 to 1, default 0.8).

Response: `pairs`, highest first, each with `answer_a_id`, `answer_b_id` (sorted), `embedding_score`
(meaning), `tfidf_score` (wording) and `score` = 0.7 × meaning + 0.3 × wording. Only pairs at or above
the threshold are returned.

### `POST /ask`

Request: `question` (1 to 500 characters). The service finds the three best passages in
`apps/ai/knowledge/*.md` (0.7 × meaning + 0.3 × wording, at least `AI_RETRIEVAL_MIN_SCORE`, default 0.15)
and answers only from them. Response: `answer` (up to 2,000 characters) and `sources` (`id`, `file`,
`heading`, `score`). The teacher help assistant uses it through NestJS (`POST /assistant/ask`, G14).

## Streaming

`/score-short` and `/ask` stream when the caller sends `Accept: text/event-stream`. Events:

| Event | Data |
| --- | --- |
| `sources` | `/ask` only, first: the passages used |
| `delta` | `{"text": "..."}`, the next piece of the reason or answer |
| `done` | The full response, as without streaming |
| `error` | `{"detail": "..."}`: discard what arrived and retry |

The `/score-short` reason is paced word by word (35 ms between words by default, so 500 characters
take about 3 seconds): the model writes it in well under a second, which would look like a block of text
appearing at once. `AI_STREAM_WORD_DELAY_MS` changes the pause (0 to 200; 0 turns pacing off). The JSON
answer (no `Accept: text/event-stream`, used by the NestJS queue) is never paced.

Nothing is saved before `done`. Errors found before the stream starts (`401`, `422`, `503`) are normal
HTTP answers.

FastAPI publishes its own OpenAPI description at `/openapi.json`, reachable only inside the Docker
network.

## The NestJS side (`apps/api/src/modules/ai-client/`, decision G9)

- `AiClientService.scoreShort(input)` calls `POST /score-short` (95 s limit) and `streamShortScore(input)` streams
  it. Errors become three kinds: `unavailable` (503, 401, network error, timeout: retry later),
  `invalid_output` (502: retry) and `refused` (422, for example `POSSIBLE_PROMPT_INJECTION`: never retried, the
  teacher grades by hand). `health()` calls `GET /health` and remembers the answer for 15 s.
- `AiJobQueue` is a small Redis queue on the shared client: one worker, 100 s per try, 3 tries 10 s then 60 s
  apart. A job is only an answer id, so no question or answer text is kept in Redis.
- Grading queues a suggestion for each short answer when a student submits. The review page streams the reason to
  the browser for every answer without a ready suggestion, and "Ask again" does the same
  (`POST /answers/{answerId}/suggestion` with `Accept: text/event-stream`): at most 30 requests per teacher per
  minute. An answer the AI refused is graded by hand: asking again answers 422 `AI_REFUSED` without calling the AI.
- **When the AI is down:** suggestions end as `failed` after the retries, the review page shows "Suggestions
  unavailable, grade manually", and the teacher can still confirm every score. QCM grading never calls the AI.
  Pending suggestions are queued again when the API starts.

- **Teacher help assistant (decision G14).** `AiClientService.streamAsk(question)` calls `POST /ask` with
  `Accept: text/event-stream`. `POST /assistant/ask` (teachers only) checks the limit of 5 questions per teacher
  per minute (429 with `Retry-After`), then `health()` (503 `AI_UNAVAILABLE`), then streams `delta` pieces and
  `done` `{answer, sources}` (source headings only; the panel shows only the answer) or `error`. Only the question text is sent; nothing is saved
  and the question is never logged. The panel is `apps/web/src/features/assistant/`.
- **Similar answers (US-36, decision G10).** `AiClientService.similarity(questionId, answers, threshold)` calls
  `POST /similarity` with threshold 0.8. Grading queues one job per exam (`similarity`, 15 minutes per try, 3 tries)
  when the teacher presses "Check similar answers" or the exam closes. For each short question it sends the
  submitted, non-blank answers **under random ids made for that call, and a random question id**, so the service
  never sees our ids or anything about a student (G7). Over 50 answers or 25,000 characters, the answers are
  split into blocks and every two blocks are sent together (at most 100 answers and 50,000 characters per call),
  so every two answers are compared at least once; the best score of a pair is kept. When the AI is down, the
  check ends as `failed`, the pairs already found stay, and the page offers "Try again".
