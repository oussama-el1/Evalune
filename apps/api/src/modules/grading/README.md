# Grading module

Owner: Member 3. Scores answers, helps the teacher review them, publishes results and shows each student
their own result. Stories US-34 to US-36, US-38 and US-39; decisions G1 to G12 in `docs/decisions.md`.

## How it works

1. **A student submits** (`attempt.submitted`, sent by ExamSessions after its commit). `GradingListener`
   scores every QCM answer at once (`qcm-scoring.ts`, G8) and creates one `AnswerGrade` per short answer with
   `aiStatus = pending`, then queues an AI suggestion for each (G9). A failure is logged and never undoes the
   submission. It then emits `grading.scores-changed` so live statistics refresh.
2. **The teacher reviews short answers.** The AI suggestion (score, reason, confidence) streams into the review
   page. The teacher confirms or changes the score (`PUT /answers/{answerId}/final-grade`); only the teacher's
   final score counts.
3. **Answer-key correction (G4).** `PATCH /questions/{questionId}/answer-key` writes the frozen key through
   `ExamsService.updateFrozenAnswerKey` under the exam lock and rescores that question in the same transaction;
   `POST /exams/{examId}/grading/qcm/regrade` rescores the whole exam.
4. **Similar answers (G10).** On `exam.closed`, or when the teacher asks, the AI service compares the short
   answers. Each close pair is stored once (`SimilarityPair`) and can be dismissed or escalated to an
   integrity case.
5. **Publishing (G11).** The publication page lists the checks (every score final, short answers reviewed,
   open integrity cases). Publishing moves the exam to Results published through `ExamsService`, writes one
   frozen `AttemptResult` per submitted attempt in the same transaction, audits it, and notifies the students
   after the commit. Publishing twice changes nothing.
6. **Student results (G12).** A student sees a state before publication, and the frozen score (plus the
   per-question correction when the exam allows it) afterwards, with a PDF report.

## Routes

| Route | Who |
| --- | --- |
| `GET /grading/exams` | Teacher: their exams to grade |
| `GET /exams/{examId}/grading`, `GET .../grading/qcm`, `GET .../grading/short-answers`, `POST .../grading/qcm/regrade` | Exam owner |
| `GET /answers/{answerId}/grading`, `POST .../suggestion`, `PUT .../final-grade` | Exam owner of the answer |
| `PATCH /questions/{questionId}/answer-key` | Exam owner, while Open, Closed or In review |
| `GET /exams/{examId}/similar-answers`, `POST .../similar-answers/check` | Exam owner |
| `POST /similarity-pairs/{pairId}/dismiss`, `POST .../escalate` | Exam owner of the pair |
| `GET /results/exams`, `GET /exams/{examId}/results/publication`, `POST .../results/publish` | Exam owner |
| `GET /students/me/results`, `GET .../{examId}`, `GET .../{examId}/report.pdf` | The student, own results only |

Escalating a similar pair needs `IntegrityService.openCase` from the integrity module (S5); until that method
is merged the route answers `501 NOT_IMPLEMENTED` and the pair stays open.

## Files

| File | Role |
| --- | --- |
| `grading.listener.ts` | Reacts to `attempt.submitted` and `exam.closed` |
| `grading.service.ts`, `qcm-scoring.ts` | QCM scoring, regrade and answer-key correction |
| `short-answer-grading.service.ts` | Short-answer queue, AI suggestions, final grades |
| `similar-answers.service.ts` | Similarity checks, dismiss and escalate |
| `results-publication.service.ts`, `results-scoring.ts` | Publication checks and the publish transaction |
| `student-results.service.ts`, `student-results-view.ts`, `result-report.ts` | A student's own results and PDF |
| `grading-data.ts` | Shared reads (frozen questions, answers, readiness) |
| `integrity-preview.ts` | The open integrity cases shown on the grading overview |
| `grading-events.ts` | The `grading.scores-changed` event |

## Data

Grading owns `answer_grades`, `attempt_results` and `similarity_pairs`. Everything else comes from the owner
services: `ExamsService` (exam, frozen questions, lifecycle), `ExamSessionsService` (attempts, answers),
`InvitationsService` (eligible students), `IntegrityService` (open cases), `UsersService` and
`OrganizationsService` (names). The integrity decisions used when publishing are still read from
`integrity_decisions` until the integrity module exposes them.

## Tests

`pnpm --filter @evalune/api test` runs `apps/api/test/grading/` (scoring rules, routes, authorization and
failure cases).
