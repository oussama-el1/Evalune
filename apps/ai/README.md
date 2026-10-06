# apps/ai: Python FastAPI service (internal only)

Owner: Member 3. Only the API container calls it (`AI_SERVICE_URL`), never the browser.

| Route | Purpose |
| --- | --- |
| `POST /parse` | Read a .docx / .csv exam into questions |
| `POST /score-short` | Suggest a score for a short answer |
| `POST /similarity` | Find very similar answers between students |

Models are stored in `models/` (Docker volume, not committed).
