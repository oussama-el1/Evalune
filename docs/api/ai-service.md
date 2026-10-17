# Internal AI service

A Python FastAPI service in `apps/ai/`, owned by Member 3. It runs in the `ai` container. Only the
NestJS `ai-client` module calls it, through `AI_SERVICE_URL`. The browser never calls it.

## Principles

- Models are open source and run on our server (stored in the `models` volume, not in Git). No exam
  content is sent to an outside AI company.
- Member 3 picks and tests the language model and the similarity model before building AI features.
- Calls go through a Redis queue with time limits and retries (`ai-client`). When the service is down,
  QCM grading still works, AI jobs wait in the queue, and the interface shows that AI is unavailable.
- AI output is a suggestion. The teacher confirms every score before anything is published.
- The short-answer reason is streamed to the teacher (required by the LLM module), with a rate limit
  per user.

## Routes

| Method | Route | Input | Output | Source |
| --- | --- | --- | --- | --- |
| `POST` | `/parse` | .docx or .csv file | Preview questions, each marked OK, Check or Error | Specification |
| `POST` | `/score-short` | Question, reference answer, student answer | Suggested score, one-line reason, confidence | Specification |
| `POST` | `/similarity` | All short answers of one question | Pairs of students with a similarity score | Specification |
| `POST` | `/answer-key` | Imported questions with an unclear answer | Suggested answer key | Route inventory; stretch, built only after the MVP works |
| `GET` | `/health` | None | Whether the service is ready (Docker health check, "AI is down" screens) | Route inventory |

Member 3 defines the request and response schemas when building each route, and the same types are
used in `apps/api/src/modules/ai-client`. FastAPI publishes its own OpenAPI description at
`/openapi.json`, reachable only inside the Docker network.
