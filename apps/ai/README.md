# Evalune AI service

Internal FastAPI service. The NestJS API calls it; the browser does not.

## Routes

- `GET /health` — service health check
- `POST /score-short` — suggest a short-answer score, confidence, and reason

Scoring uses `Qwen/Qwen2.5-3B-Instruct` locally. AI scores are suggestions that a teacher must confirm.

## Run locally

From `apps/ai`:

```bash
pip install -r requirements.txt
set -a && source ../../.env && set +a
uvicorn app.main:app --reload --port 8000
```

Open Swagger at <http://localhost:8000/docs>.

## Tests

```bash
python -m pytest -v
```
