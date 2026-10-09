# Internal AI service

Python FastAPI service in `apps/ai/`, owned by Member 3. It runs in the `ai` container and is reached
only by the NestJS `ai-client` module through `AI_SERVICE_URL`. **The browser never calls it.**

## Principles

- Models are open-source and run on our server (`models` volume, not committed).
  **No exam content is sent to an outside AI company.**
- Member 3 picks and tests the language model and the similarity model before building AI features.
- Calls go through a Redis queue with time limits and retries (`ai-client`). When the service is down,
  QCM grading still works and AI jobs wait in the queue; the UI shows a clear "AI unavailable" state.
- AI output is a suggestion. The teacher confirms every score before anything is published.
- The short-answer reason is **streamed** to the teacher (LLM module requirement), with a rate limit per user.

## Routes

| Method | Route | Input | Output | In spec |
| --- | --- | --- | --- | --- |
| `POST` | `/parse` | .docx or .csv file | Normalized preview questions, each OK / Check / Error | ✅ |
| `POST` | `/score-short` | Question, reference answer, student answer | Suggested score, one-line reason, confidence | ✅ |
| `POST` | `/similarity` | All short answers of one question | Pairs of students with a similarity score | ✅ |
| `POST` | `/answer-key` | Ambiguous imported questions | Suggested answer key | Route inventory only |
| `GET` | `/health` | — | Readiness for NestJS and operations | Route inventory only |

Request and response schemas are defined by Member 3 when the routes are implemented and mirrored in
`apps/api/src/modules/ai-client`. FastAPI generates its own OpenAPI at `/openapi.json` inside the
Docker network.
