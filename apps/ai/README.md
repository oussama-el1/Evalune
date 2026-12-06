# Evalune internal AI service

FastAPI service for teacher help, grading suggestions, and answer similarity.
It uses OpenAI for generation and embeddings because running local models exceeds
our available hardware capacity (decision G7). Full contract: `docs/api/ai-service.md`.

This service is internal. NestJS calls it using a shared service key; the browser
must not call it directly or receive the key.

## Environment

Configure the project-root `.env`:

```dotenv
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_API_KEY=your_openai_api_key
OPENAI_MODEL=gpt-6.2-sol
OPENAI_EMBEDDING_MODEL=text-embedding-3-small
AI_SERVICE_TOKEN=your_random_secret_of_at_least_32_characters
AI_SERVICE_URL=http://ai:8000
```

`AI_SERVICE_TOKEN` must have the same value in FastAPI and NestJS. Without a key or a
token the service still starts, but `/health` and every feature endpoint answer `503`.
NestJS sends:

```http
Authorization: Bearer <AI_SERVICE_TOKEN>
```


## Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Check that the key and the service token are set |
| POST | `/ask` | Retrieve knowledge and generate an answer with sources |
| POST | `/score-short` | Suggest a score, reason, and confidence |
| POST | `/similarity` | Find similar answers to one question |

All feature endpoints require the service key. `/ask` and `/score-short` stream
text when the caller sends `Accept: text/event-stream`; otherwise they return
complete JSON. Streams use `delta`, `done`, and `error` events, plus `sources`
for `/ask`. Partial grading output must not be saved before `done`.

## Implemented safeguards

- Bearer authentication and input/output validation.
- Structured grading JSON, score bounds, and a basic prompt-injection phrase check.
- Async OpenAI calls, up to four concurrent operations per process, and up to
  three concurrent embedding batches per operation.
- Request timeouts, cancellation cleanup, and HTTP/SSE error handling.

NestJS owns
user authentication, exam permissions, per-user rate limiting, and saved results.

## Start

From `apps/ai`, with your virtual environment activated:

```bash
make install
make start
```

Swagger: `http://localhost:8000/docs`. Click **Authorize** and enter the service
key without the `Bearer` prefix.
