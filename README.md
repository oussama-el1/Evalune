
# Evalune

## Description

Evalune is a 100% online exam platform. Teachers import an exam from a .docx or .csv file, publish it and invite students with a link. Students take the exam in their browser under anti-cheating protection (Secure Exam Mode). Exams can be **remote** (from anywhere) or **on-site** (location checked). QCM are corrected automatically; AI suggests scores for short answers; the teacher always has the final word.

### Key features

- Exam import from .docx / .csv with preview
- Remote and on-site exams (map area, school network, room code)
- Live exam with autosave and server timer
- Secure Exam Mode with live alerts to the teacher
- AI-assisted short-answer grading and similar-answer detection
- Results, statistics, PDF / CSV export

## Getting started

```bash
corepack enable && pnpm install
cp .env.example .env && cp apps/api/.env.example apps/api/.env   # fill in CHANGE_ME values
pnpm dev:infra && pnpm dev:api      # then, in another terminal: pnpm dev:web
```

Open <http://localhost:5173>. Full guide and the production-style run (`docker compose up --build`):
[docs/architecture.md](docs/architecture.md#running-the-project).
