# Evalune AI service

Internal FastAPI service called by the NestJS API. Models run locally, and all
scores and similarity flags are suggestions that a teacher must review.

## Features

- Suggest scores, reasons, and confidence for short answers
- Detect unusually similar answers to the same question
- Answer teachers' questions about using Evalune
- Report service health

## Models

| Feature | Model or method |
| --- | --- |
| Short-answer scoring | `Qwen/Qwen2.5-3B-Instruct` |
| Answer similarity | 70% multilingual embeddings + 30% character TF-IDF |
| Platform-help retrieval | 70% multilingual embeddings + 30% word TF-IDF |
| Platform-help generation | `Qwen/Qwen2.5-3B-Instruct` |

The embedding model is
`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`.

CUDA is used when available; otherwise inference runs on CPU. Model files are
downloaded to the Hugging Face cache and reused between requests.

## Run locally

`HF_TOKEN` must be configured in the project `.env` for scoring and platform-help
generation.

```bash
cd apps/ai
pip install -r requirements.txt
set -a && source ../../.env && set +a
uvicorn app.main:app --reload --port 8000
```

Open the API documentation at <http://localhost:8000/docs>.

## Routes

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Check service availability |
| `POST` | `/score-short` | Suggest a score, reason, and confidence |
| `POST` | `/similarity` | Find similar answer pairs |
| `POST` | `/ask` | Answer a teacher's question about Evalune |

For `/similarity`, send all final answers for one short-answer question in the
same request.

`/ask` receives one `question` and returns one grounded `answer`. It retrieves
the three most relevant sections from `knowledge/platform_help.md` before asking
Qwen to answer.

## Platform-help knowledge

Teacher help is stored in `knowledge/platform_help.md`. Each `##` section is one
retrieval chunk. Document embeddings and the fitted TF-IDF index are built once
and cached in memory. Restart the AI service after changing the knowledge file.

## Tests

```bash
# All tests
python -m pytest -v

# Similarity code tests
python -m pytest -v tests/test_similarity_code.py

# Similarity endpoint tests
python -m pytest -v tests/test_similarity_endpoint.py

# Real similarity-model tests
python -m pytest -v -s tests/test_similarity_model.py

# RAG code tests
python -m pytest -v tests/test_rag_code.py

# RAG endpoint tests, including real endpoint cases when HF_TOKEN is set
python -m pytest -v -s tests/test_rag_endpoint.py

# Real RAG retrieval and Qwen tests
python -m pytest -v -s tests/test_rag_model.py
```

Real-model tests may download model files on their first run.

## Service boundaries

- The browser never calls this service directly; NestJS calls it internally.
- This service does not access PostgreSQL. NestJS reads inputs and stores results.
- A similarity flag is evidence for teacher review, not proof of cheating.
- The help assistant answers only from the local platform-help knowledge base.
