# Grading module: handoff notes

Owner: Member 3 (oafidi). Last updated: 2026-12-05 (US-39).

**Which branch holds which story** (team rule: one story = one branch = one PR):

| Story | Branch | State |
| --- | --- | --- |
| US-34 QCM grading + US-35 short answers | `feat/m3-grading` | Committed locally, not pushed, no PR yet |
| US-36 similar answers | `feat/m3-similar-answers` | Merged into `main` (#102) |
| US-38 publish results + US-39 student results | `feat/m3-results` (merged with `main`) | Merged into `main` (#105). US-38 + US-39 in one PR is the team's deliberate exception |
| US-40 statistics and exports | `feat/m3-analytics` (merged with `main`) | Pushed, PR open. Handoff: [`../analytics/README.md`](../analytics/README.md) |

`feat/m3-results` contains US-34/35/36 through `main`. Never commit US-38 or US-39 work to another branch.

This file is for the next person (or the next Claude session) who works on grading. It explains what the
code does in plain words, what is finished, what is waiting on other people, and what to do next.
**Read it before you change anything in this module.**

- Sections 1–7: **US-34**, automatic QCM grading.
- Section 8: **US-35**, short answers reviewed with AI suggestions (also the `ai-client` module).
- Section 9: **who we are waiting for, for US-34 and US-35**, in one list.
- Section 10: **US-36**, similar answers between students, and who we are waiting for.
- Section 11: **US-38**, publish results, and who we are waiting for.
- Section 12: **US-39**, a student's own score and corrections, and who we are waiting for.
- **US-40** (statistics and exports) has its own handoff: [`apps/api/src/modules/analytics/README.md`](../analytics/README.md).

---

## 1. The issue: US-34 "Get QCM corrected automatically"

> As a Teacher, I want to get QCM corrected automatically.
> **Done when:** scores exist as soon as the student submits.

A QCM is a multiple-choice question. There are two kinds:
- `qcm_single`: one correct option (radio buttons);
- `qcm_multiple`: one or more correct options (checkboxes), optionally with `partialCredit`.

Short answers (`short`) are **not** part of US-34. The AI suggests their scores in US-35 (section 8).

Routes of the issue (all in `docs/api/openapi.yaml`, search `US-34`):

| Route | Status |
| --- | --- |
| `GET /grading/exams` | ✅ done (earlier commit 65ed1ae) |
| `GET /exams/{examId}/grading` | ✅ done |
| `GET /exams/{examId}/grading/qcm` | ✅ done |
| `POST /exams/{examId}/grading/qcm/regrade` | ✅ done |
| `PATCH /questions/{questionId}/answer-key` | ⚠️ built, but answers **501** until Member 2 adds two methods (see §5) |

Screens: `TeacherGradingIndex` → `GradingIndexPage`, `TeacherGradingOverview` → `GradingOverviewPage`,
`TeacherQcmSummary` → `ChoiceQuestionReviewPage` (all in `apps/web/src/features/ai-correction/pages/`).

### Definition of done: where each item stands

- [x] Scores exist as soon as the student submits. ⚠️ This works for **every** submit that goes through
  `ExamSessionsService.submit()`. Today the only caller is the anti-cheating auto-submit, because the normal
  student "Submit" route doesn't exist yet (Member 2, see §5).
- [x] Success, validation (422), authorization (401/403) and failure tests (`apps/api/test/grading/`)
- [x] DTOs validated, shared guards from `access-control` used (`RolesGuard`, `ExamOwnerGuard`)
- [x] Notification: **none needed**, deliberately. Students can't see scores until results are published
  (US-38), and only the exam owner grades. This reasoning is written in decision G8. A reviewer may ask about
  it: point them to G8.
- [x] Docs updated: `openapi.yaml` (real schemas for the 5 routes), `database.md` (QCM grades + scoring
  table), `decisions.md` (G8, **Proposed**: the team must confirm it).
- [ ] PR opened and reviewed (see §7)
- [ ] Answer-key correction really saves the key (blocked on Member 2, §5)

---

## 2. How it works, in plain words

### When a student submits
1. Member 2's code (`apps/api/src/modules/exam-sessions/exam-sessions.service.ts`, `submit()`) marks the
   attempt as submitted. **After** the database transaction is saved, it sends an in-app event called
   `attempt.submitted`. The event carries the exam id, the attempt id and the student's answers. Its shape
   is `AttemptSubmitted` in `apps/api/src/common/events.ts`.
2. Our listener `grading.listener.ts` hears that event and calls `GradingService.gradeSubmission()`.
3. `gradeSubmission()` loads the exam's questions **from the frozen copy** (see below), scores each QCM answer
   with `scoreChoice()`, and saves one row per answer in the `answer_grades` table (`AnswerGrade`):
   `autoScore` = the computed score, `finalScore` = the same, `aiStatus` = null.
   Before writing, it locks the exam row (`ExamsService.lockForSession`), the same order as every save
   and submit (exam first, then attempt). Without it, grades written while students submit or save
   deadlock in Postgres, and the QCM scores are lost. Short-answer grades are written the same way.
4. If anything fails, the listener only **logs** the error. It never breaks the student's submit. The teacher
   can always fix missing scores with "Regrade all QCM".

### What "frozen copy" means
When a teacher publishes an exam, every question is copied as JSON into `ExamQuestion.frozen` (decision E1):
its text, options, correct options, partial credit flag and points. Students answer that copy. If the
teacher later edits the question in the bank, the exam doesn't change. **Grading always reads the frozen copy,
never the bank question.** `parseFrozenQuestion()` reads that JSON safely.

### The scoring rule (decision G8, `qcm-scoring.ts`)
| Question | Score |
| --- | --- |
| `qcm_single` | full points if the student picked exactly the key option, else 0 |
| `qcm_multiple` | full points if they picked every key option and nothing else, else 0 |
| `qcm_multiple` + `partialCredit` | `points × max(0, (right picks − wrong picks) / number of key options)`, rounded to 2 decimals |

An empty answer gets 0. Example: key = {a, b, c}, 3 points, partial credit on. Picking {a, b} gives 2. Picking
{a, b, d} gives 1. Picking everything {a, b, c, d} gives 2. Picking {a, d} gives 0.

### Saving grades (`writeGrades()` in `grading.service.ts`)
- There is one grade per answer (decision G1; `answerId` is unique in the database).
- The method first does `createMany(... skipDuplicates)`: new grades are created and existing ones are left
  alone. So receiving the same event twice is harmless.
- If some grades already existed, it updates them, grouped by score:
  - a grade **not confirmed** by a teacher (`confirmedAt` is null): `autoScore` and `finalScore` both change;
  - a grade **confirmed** by a teacher: only `autoScore` changes, so the teacher's manual score is kept.

### The teacher screens
- **Overview** (`getOverview`): how many students submitted, how many questions are QCM, and a warning
  (`choiceQuestionIssue`) if the answer key looks wrong. "Looks wrong" means at least 3 students submitted and
  half or more picked the same option that is **not** in the key.
- **QCM summary** (`getQcmSummary`): for each QCM question, the % of students with full points
  (`correctRate`), the average score, and the % that picked each option. `suggestedOptionId` is the suspicious
  wrong option, or null. Percentages are out of **submitted attempts**, so a student who skipped the question
  counts as 0.
- **Regrade** (`regradeQcm`): recomputes every submitted QCM answer from the frozen key and creates any
  missing grade. It writes an audit log entry `grading.qcm_regraded` (decision G3: grade history = audit log).

### Who may do what
- Every route needs the **teacher** role. `RolesGuard` gives 403 to students and admins.
- The exam routes also use `ExamOwnerGuard`. It gives 404 (not 403, on purpose: it doesn't reveal that the
  exam exists) to a teacher who doesn't own the exam, and 422 for a bad id. On a write in a suspended
  organization it gives 409 `ORGANIZATION_SUSPENDED`.
- The PATCH route has the exam id in the **body**, not the URL, so the guard can't run. `correctAnswerKey()`
  repeats the same checks by hand.
- Scores may change (regrade, key correction) only while the exam is `open`, `closed` or `in_review`.
  Otherwise you get 409 `CONFLICT`: published results must never move (decision G2).

---

## 3. File map

Backend (`apps/api/src/modules/grading/`):

| File | What it does |
| --- | --- |
| `qcm-scoring.ts` | Pure scoring functions, with no database: `scoreChoice`, `parseFrozenQuestion` |
| `grading.listener.ts` | Hears `attempt.submitted` → `gradeSubmission` |
| `grading.service.ts` | All the logic: list exams, overview, QCM summary, regrade, answer-key correction, saving grades |
| `grading.controller.ts` | `GET /grading/exams`, `PATCH /questions/:questionId/answer-key` |
| `exam-grading.controller.ts` | `GET /exams/:examId/grading`, `GET .../qcm`, `POST .../qcm/regrade` |
| `dto/correct-answer-key.dto.ts` | Body validation for the PATCH: `examId`, `correctOptionIds`, `reason` (3–1000 chars) |
| `grading.module.ts` | Wires the above together; imports `AccessControlModule` and `ExamsModule` |

Shared types: `packages/contracts/src/grading.ts` (response and request shapes).
`packages/contracts/src/errors.ts` gained the `NOT_IMPLEMENTED` error code.

Frontend (`apps/web/src/features/ai-correction/`): `grading-api.ts` (API calls), `grading-types.ts`, and
`pages/GradingOverviewPage.tsx` and `pages/ChoiceQuestionReviewPage.tsx`. These now use the real API. The
short-answer and similar-answer pages still use `grading-mock-data.ts`; they belong to US-35 and US-36.

Tests (`apps/api/test/grading/`): `qcm-scoring.test.ts` (the rules) and `grading-routes.test.ts` (a real
Nest app with a fake database: listener, every route, 401/403/404/409/422/501).

---

## 4. How to run and check

```bash
pnpm --filter @evalune/contracts build          # after any change in packages/contracts
cd apps/api && pnpm test                         # all API tests
pnpm --filter web build                          # type-checks and builds the web app
```

⚠️ **Known trap:** `apps/api/dist/test-build/test/grading/qcm-score.test.js` is an old compiled test whose
source no longer exists. `pnpm test` runs it and it fails (`gradeAttempt is not a function`). It's git-ignored
build output, so deleting `apps/api/dist/test-build` fixes it. Not a real failure.

To run only the grading tests:
```bash
cd apps/api && npx tsc -p tsconfig.test.json && node --test dist/test-build/test/grading/grading-routes.test.js dist/test-build/test/grading/qcm-scoring.test.js
```

---

## 5. What is left, and who we are waiting for

### Waiting for Member 2: **yslami** (GitHub `yaasinslami`). Owns `questions`, `exams`, `exam-sessions`.
We are **not allowed** to edit their modules (docs/ownership.md), so ask them for these:

1. **Two methods for the answer-key correction** (decision G4, signatures in `docs/architecture.md` ~lines 240–294):
   - `QuestionsService.updateAnswerKey(tx, questionId, { correctOptionIds }, reason, actorId)`: changes the key in the question bank and writes the audit entry;
   - `ExamsService.updateFrozenAnswerKey(tx, examId, questionId, { correctOptionIds })`: changes the key in the exam's frozen copy.

   **When they exist**, in `grading.service.ts` → `correctAnswerKey()`:
   - replace the `throw new AppError(HttpStatus.NOT_IMPLEMENTED, ...)` with the commented code just above it (marked `TODO(Member 2, G4)`);
   - add `QuestionsService` to the constructor and `QuestionsModule` to `grading.module.ts`;
   - in `test/grading/grading-routes.test.ts`, change the "answers 501" test so it expects 200 `{ regradedCount }`, and check that the key changed and the grades moved;
   - in `docs/api/openapi.yaml`, remove the `'501'` response of `PATCH /questions/{questionId}/answer-key`;
   - optionally remove `NOT_IMPLEMENTED` from `packages/contracts/src/errors.ts` if nothing else uses it;
   - in `ChoiceQuestionReviewPage.tsx`, the 501 message in `answerKeyErrorMessage()` can go.
2. **The student submit route `POST /attempts/{attemptId}/submit`** (US-29). Without it, a student clicking
   "Submit" doesn't trigger grading yet. Nothing changes on our side: the listener already works for any submit.
3. **`ExamsService.markInReview(tx, examId)`** (decision L2). The exam should move `closed → in_review` once
   every submitted attempt has its automatic scores. When it exists, call it at the end of `gradeSubmission()`
   when the exam is closed and every submitted attempt is graded. This is probably better done with US-35,
   since "every score" includes short answers.
4. **(Nice to have)** `ExamSessionsService.listAnswers(examId, ...)` and `ExamsService.getFrozenQuestions(examId)`.
   Right now Grading reads the `answers` and `exam_questions` tables directly with Prisma, as `listExams()`
   already did. Decision C7 prefers going through the owner's service. When those methods exist, switch
   `loadExamQuestions()` and the `answer.findMany` calls to them.

### Needs a team decision
- **G8 is "Proposed"** in `docs/decisions.md`: the partial-credit formula, PATCH regrading in the same step,
  and the allowed statuses. Ask Member 2 and Member 4 to confirm it, then remove the "Proposed" mark.

### Reviews needed on the PR
- **Member 4** (Tech Lead): `packages/contracts` changed (`grading.ts`, `errors.ts`). Every contracts change needs their review.
- **Member 2**: `grading.module.ts` now imports `ExamsModule`.

### Our own work, not started (other issues, same module)
- ~~US-35 short-answer AI review~~ (done, section 8). ~~US-36 similar answers~~ (built, section 10). Still to do:
  US-38 publish results, US-39 student results. The overview page still lacks its integrity and "next step" panels.
- Tick the Grading line in `docs/ownership.md` only once the PR is **merged** (that doc's rule).

---

## 6. Design choices worth knowing (so you don't undo them by accident)
- **PATCH answer-key regrades in the same transaction.** If the key changed but the scores didn't, scores
  would silently be wrong until someone pressed "Regrade". Doing both in one step prevents that.
- **The listener never throws.** A grading bug must not stop a student's submit from being saved.
- **The 501 is deliberate.** It's honest that the feature is waiting on a dependency, and every check before
  it (404/409/422) is already real and tested.
- **Numbers:** scores are `Decimal(6,2)` in the database and plain JSON numbers in the API (decision C6).

---

## 7. Status of the branch (2026-12-04)
- **US-35 is committed on the same branch** as `feat(grading): review short answers with AI suggestions (US-35)` (see section 8). Not pushed, no PR yet.
- The US-34 work is committed on `feat/m3-grading` as `feat(grading): grade QCM on submit and add the QCM summary and regrade (US-34)`. It is **not pushed** and has **no PR** yet.
- Next steps: push the branch, open a PR to `main`, and ask Member 4 (contracts) and Member 2 (ExamsModule import) to review it.
- `members_tasks.md` at the repo root is untracked and was left out on purpose. Check what it is.


---

## 8. US-35: "Review short answers with AI suggestions"

> As a Teacher, I want to review short answers with AI suggestions.
> **Done when:** I see the answer, reference, AI score, reason and confidence, and I can accept or change the score.

### What was decided (decision G9, **Proposed**: Member 4 must confirm it)
1. **When the AI is asked:** automatically when a student submits, **and** on request ("Ask the AI again").
2. **How:** automatic suggestions go through a Redis job queue. The page shows "Preparing a suggestion…" and
   checks every 5 s. "Ask the AI again" **streams** the reason live, word by word (an LLM-module requirement),
   and saves it at the end.
3. **AI down:** the suggestion becomes `failed`. The page shows "Suggestions unavailable. Grade manually;
   nothing is lost." with a "Try again" button. **The teacher can always save a score without a suggestion.**
4. **The AI never sets the final score.** Only the teacher's PUT does.
5. **No notification.** Students only see scores after results are published (US-38).
6. **Queue:** a small queue of our own on the shared Redis client. We did not add BullMQ, so there is no new
   dependency and no second Redis client.

### Routes (all in `docs/api/openapi.yaml`, search `US-35`)
| Route | What it does |
| --- | --- |
| `GET /exams/{examId}/grading` | (US-34 route) now also gives short-answer counts and `aiAvailable` |
| `GET /exams/{examId}/grading/short-answers` | The review queue. Filters `questionId`, `status` (`to_review`/`reviewed`/`all`), `offset`, `limit` (max 100). Unconfirmed first, then the lowest confidence |
| `GET /answers/{answerId}/grading` | One answer: question, reference, grading notes, student, answer text, suggestion, final score, comment, who confirmed it and when |
| `POST /answers/{answerId}/suggestion` | Ask the AI again. JSON queues it; `Accept: text/event-stream` streams it |
| `PUT /answers/{answerId}/final-grade` | `{ score, comment? }`. Accept means sending the AI's score. Written to the audit log |

Screens: `TeacherShortAnswerReview` and `TeacherShortAnswerReviewAiDown` are both `ShortAnswerReviewPage`. The
"AI down" look comes from the data, not from a separate URL. `TeacherGradingOverview` shows the
"Short answers" panel again.

### Definition of done
- [x] I see the answer, reference, AI score, reason and confidence; I can accept or change the score.
- [x] Success, 422, 401/403/404, 409 and failure (AI down, broken stream, rate limit) tests:
  `apps/api/test/grading/short-answer-routes.test.ts`, `apps/api/test/ai-client/*.test.ts`.
- [x] DTOs validated (`dto/set-final-grade.dto.ts`, `dto/short-answer-queue-query.dto.ts`). Shared guards
  (`RolesGuard`, `ExamOwnerGuard` on the exam route).
- [x] Notification: **none needed**, for the reason in G9 (point 5 above).
- [x] Docs: `openapi.yaml` (4 routes with real schemas, plus the overview fields), `database.md` (short-answer
  grade lifecycle and Redis keys), `decisions.md` (G9), `ai-service.md` (the NestJS side), `architecture.md`
  (`ai-client` methods).
- [ ] G9 confirmed by the team; PR reviewed (see section 9).

### How it works, in plain words

**1. A student submits.** Our listener (`grading.listener.ts`) now does two things. First the QCM scoring, as
before. Then `ShortAnswerGradingService.gradeSubmission()`, which creates one `AnswerGrade` per short answer:
- if the answer is blank: `aiStatus = ready`, AI score 0, reason "No answer was given.", and no AI call;
- otherwise: `aiStatus = pending`, and the answer id is put on the Redis queue `short-score`.

**2. The queue worker asks the AI.** `AiJobQueue` (in `ai-client`) runs one job at a time. For each answer id,
`runSuggestion()` reads the answer text and the frozen question (with its reference answer and grading notes),
calls the Python service `POST /score-short`, and saves `aiScore` (capped at the points), `aiReason` and
`aiConfidence`, with `aiStatus = ready`. It never touches `finalScore`.
- If the AI is down, the job is tried again after 10 s, then after 60 s. After the 3rd failure it becomes
  `failed` ("The AI was unavailable").
- If the AI service refuses the answer (it looks like instructions to the model, "prompt injection"), it
  becomes `failed` at once ("must be graded by hand"), with no retry.
- The job holds **only the answer id**. If Redis or the API restarts, nothing is lost: at start-up we put
  every grade that is still `pending` in the database back on the queue.

**3. The teacher opens the review page.** It loads the queue list, then one answer at a time. Keyboard: `a`
accepts the suggestion, ← and → move between answers. While a suggestion is pending, the page asks again every
5 s. Confidence is shown as a %. Below 60% it is highlighted ("check this one").

**4. The teacher saves a score.** "Accept 3/4" sends the AI's score; "Save" sends their own. Either way,
`PUT final-grade` sets `finalScore`, `comment`, `confirmedById` and `confirmedAt`, and writes the audit event
`grading.short_answer_confirmed` with the previous score, new score, AI score and whether the suggestion was
accepted (G3: the audit log is the grade history). This works even when the suggestion is pending or failed.

**5. "Ask the AI again".** The page calls `POST /answers/{id}/suggestion` with `Accept: text/event-stream`.
The API checks, in order:
- that you own the exam (404 otherwise);
- that the exam is Open/Closed/In review (409);
- that no suggestion is already pending (409);
- the rate limit of 30 per minute per teacher (429);
- that the question has a reference answer (422);
- that the AI is up (503 `AI_UNAVAILABLE`);
- and takes a lock so two streams can't run on the same answer (409).

Then it passes the AI's words to the browser as they arrive and saves the result at the end. If the stream
breaks, the suggestion becomes `failed` and the page shows the "unavailable" notice.

**Who may do what.** Teachers only (`RolesGuard`). The `/answers/...` routes have no exam id in the URL, so
`ExamOwnerGuard` can't run; `loadOwnedShortAnswer()` repeats its checks by hand, as `correctAnswerKey()` does.
These checks are: exam owner, organization member, and writable organization on writes. An unknown answer,
an unsubmitted answer, a QCM answer or another teacher's exam all give 404.

### Files added or changed for US-35
| File | What it does |
| --- | --- |
| `ai-client/ai-client.service.ts` | HTTP client for the Python service: `scoreShort`, `streamShortScore`, `health` (15 s cache), error kinds |
| `ai-client/ai-job-queue.ts` | The Redis queue: `enqueue`, `process`, retries, time limit, recovery at start |
| `ai-client/ai-client.module.ts` | Provides and exports both |
| `grading/short-answer-grading.service.ts` | All US-35 logic: submit, worker, queue list, answer detail, suggestion (queue or stream), final grade |
| `grading/answer-grading.controller.ts` | `GET /answers/:id/grading`, `POST .../suggestion`, `PUT .../final-grade` |
| `grading/exam-grading.controller.ts` | + `GET /exams/:examId/grading/short-answers` |
| `grading/grading-data.ts` | Shared helpers moved out of `grading.service.ts`: frozen questions, exam header, gradable check |
| `grading/qcm-scoring.ts` | `parseFrozenQuestion` now also keeps `referenceAnswer` and `gradingNotes` |
| `grading/grading.listener.ts`, `grading.service.ts`, `grading.module.ts` | Short answers on submit; overview counts; imports `AiClientModule` and `UsersModule` |
| `packages/contracts/src/grading.ts`, `errors.ts` | US-35 types; error code `AI_UNAVAILABLE` |
| `apps/web/src/features/ai-correction/` | `grading-api.ts` (with `streamSuggestion`); `ShortAnswerReviewPage` on the real API; the four review panels; `ShortAnswersPanel` on the overview. Short-answer mocks removed |

Nothing changed in `apps/ai/`: `/score-short` and `/health` already did what we need.

### How to check
```bash
pnpm --filter @evalune/contracts build
cd apps/api && rm -rf dist/test-build && pnpm test     # 75 tests, all passing on 2026-12-04
pnpm --filter web build
```
By hand, with `docker compose up`:
- **without `OPENAI_API_KEY`:** submit an exam → the overview says "AI suggestions unavailable" → after
  ~70 s the suggestion is `failed` → the page shows the notice → saving a score by hand works;
- **with a key:** the suggestion appears; "Ask the AI again" streams; Accept and Save both work.

Not tried yet in the real stack: Member 2's submit route doesn't exist yet (see section 9).

---

## 9. Who we are waiting for (US-34 and US-35)

Member names and GitHub accounts are in the root `README.md` and `docs/ownership.md`.

**Member 2, yslami (GitHub `yaasinslami`).** Owns `questions`, `exams`, `exam-sessions`. Ask them for:
1. `QuestionsService.updateAnswerKey` + `ExamsService.updateFrozenAnswerKey` (G4). The answer-key PATCH
   answers 501 until then; the steps are in section 5.
2. The student submit route `POST /attempts/{attemptId}/submit` (US-29). Until it exists, **nothing calls our
   listener except the anti-cheating auto-submit**, so short answers get no grade from a normal submit. The
   review page still works, because opening it creates the missing grades.
3. `ExamsService.markInReview(tx, examId)` (L2). There is a `TODO(Member 2, L2)` in
   `ShortAnswerGradingService.setFinalGrade`. When it exists, call it once the exam is Closed and every
   submitted answer has a score (QCM automatic + short answers confirmed).
4. (C7, done) Grading reads answers and attempts only through `ExamSessionsService`: `listAnswers`,
   `getSubmittedAnswer`, `getStudentIds`, `getSubmittedAttempts`, `listAnswerIds`, `countReceivedQuestions`.

**Member 4, Tech Lead.** Ask them to:
1. **Review the contracts changes** (`grading.ts`, `errors.ts`: `AI_UNAVAILABLE`, `NOT_IMPLEMENTED`).
2. **Confirm G8 and G9** in `docs/decisions.md` (both "Proposed"). Also confirm we may use the shared Redis
   client for the AI queue (B5).
3. **Add a read method to the audit log**, for example `AuditService.list({ targetType: 'answer', targetId })`.
   Grading may not read `audit_events` itself (C7), so the page shows only the last confirmation ("Graded 3/4
   by …"), not the full history. When the method exists, add a `history` list to `GET /answers/{id}/grading`.
4. **A shared rate limiter** (rate limits are theirs). Ours is a plain Redis counter in
   `ShortAnswerGradingService.checkRateLimit` with `TODO(Member 4)`.

**Member 1.** Review: `grading.module.ts` now imports `UsersModule`. We only call
`UsersService.getSummaries` for student names.

### Next steps for us
1. Push `feat/m3-grading` and open the PR to `main` (US-34 and US-35 are both committed locally).
2. Ask for the reviews above.
3. ~~US-36 (similar answers)~~: done on its own branch, see section 10.

---

## 10. US-36: "See answers that are too similar between students"

> As a Teacher, I want to see answers that are too similar between students.
> **Done when:** pairs are listed side by side.

Branch: **`feat/m3-similar-answers`** (committed locally, not pushed). Decision **G10** (Proposed) in `docs/decisions.md`.

### What was decided (with oafidi, 2026-12-05)
1. **When:** the teacher presses "Check similar answers", **and** automatically when the exam closes (a listener
   on `exam.closed`). That event doesn't exist yet (Member 2), so today only the button works.
2. **What:** short answers only. QCM picks are not text.
3. **Threshold:** 0.8, a constant (`SIMILARITY_THRESHOLD` in `packages/contracts/src/grading.ts`). It's the AI
   service's own default.
4. **Statuses:** a check and every decision are allowed only while the exam is **Closed or In review** (else 409).
5. **Undo:** `open → dismissed`, `open → escalated`, and `dismissed → escalated` (change of mind).
   **Escalated is final.** There is no "reopen" route.
6. **Notification: none from Grading.** Escalating opens a review, not a verdict, and telling students before the
   review would be unfair. Integrity sends its own notifications when it handles the case (architecture.md).

### Routes (`docs/api/openapi.yaml`, search `US-36`)
| Route | What it does |
| --- | --- |
| `GET /exams/{examId}/similar-answers?status=open\|dismissed\|escalated\|all` | The pairs side by side (names, times, texts), counts per status, the last check, `canCheck`, `aiAvailable` |
| `POST /exams/{examId}/similar-answers/check` | **New route** (not in the original inventory). Queues a check; 202 |
| `POST /similarity-pairs/{pairId}/dismiss` | False positive. Optional body `{ reason }` (3–1000 chars) → audit log |
| `POST /similarity-pairs/{pairId}/escalate` | ⚠️ Every check is real, then **501** until Member 4 adds `openCase` |
| `GET /exams/{examId}/grading` | (existing) now also gives `similarAnswerCount` (open pairs) |

Screen: `TeacherSimilarAnswers` → `SimilarAnswersPage` (`/teacher/exams/:examId/grading/similar`), now on the
real API. The overview's "Short answers" panel always links to it.

### How it works, in plain words
**1. Starting a check.** The teacher presses the button (or the exam closes). We write "running" in Redis
(`similarity:check:<examId>`) and put the **exam id** on the Redis queue `similarity` (the same `AiJobQueue`
as US-35). Because the job id is the exam id, pressing twice doesn't start two checks.

**2. The worker compares answers.** `SimilarAnswersService.runCheck()`:
- takes every **short** question of the frozen exam, and for each one, the submitted answers that aren't blank;
- **privacy (G7):** before calling the AI, every answer gets a **new random id**, used for that one call only
  (the question id is random too). The AI sees texts and throwaway ids, never our ids, names or emails. We map
  the ids back when the result arrives;
- **big classes:** the AI accepts at most 100 answers and 50,000 characters per call. So answers are cut into
  blocks of 50 answers / 25,000 characters, and every **two blocks** are sent together. That way every two answers
  meet in at least one call. If a pair is seen twice, the best score is kept;
- saves each pair at or above 0.8 **once**, with the smaller answer id first (`answerAId < answerBId`, G5).

**3. Running the check again** creates new pairs and updates the score of **open** pairs only. A dismissed or
escalated pair is never touched again, so a teacher's decision is never undone.

**4. AI down.** Same as US-35: the job is retried after 10 s, then 60 s. After the 3rd failure the check is
`failed`. The page says "The similarity check is unavailable… the pairs already found are kept", with "Try
again". Nothing is lost: pairs live in Postgres, and only the "last check" note is in Redis.

**5. The teacher decides.** Dismiss → `dismissed` + `decidedAt` + audit `grading.similarity_dismissed`.
Escalate → (when Member 4 is ready) one transaction: pair `escalated`, `IntegrityService.openCase(...)`, audit
`grading.similarity_escalated`. Until then it answers 501 and **nothing changes**.

**Who may do what.** Teachers only (`RolesGuard`). The exam routes use `ExamOwnerGuard`. The pair routes
have no exam id in the URL, so `loadOwnedPair()` repeats the guard's checks by hand (like
`correctAnswerKey()`): an unknown pair or another teacher's exam gives 404, and a suspended organization gives 409.

### For Member 4's integrity report (US-37)
`GradingService.listSimilarityForAttempt(attemptId)` (already exported; listed in architecture.md) returns
every pair that involves that attempt, **seen from its side**: `{ pairId, examId, questionId, questionNumber,
score, status, decidedAt, ownAnswerId, otherAnswerId, otherAttemptId, otherStudent }`, highest score first.
The type is `AttemptSimilarityItem` in contracts. There are no answer texts in it: the report can link to our page.

### Files added or changed for US-36
| File | What it does |
| --- | --- |
| `grading/similar-answers.service.ts` | All US-36 logic: queue worker, block splitting, list, dismiss, escalate (501), `listForAttempt` |
| `grading/similar-answers.controller.ts` | `ExamSimilarAnswersController` (GET + check) and `SimilarityPairsController` (dismiss, escalate) |
| `grading/dto/similar-answers-query.dto.ts`, `dto/similarity-decision.dto.ts` | `status` filter; optional `reason` |
| `grading/grading.service.ts` | `similarAnswerCount` in the overview; `listSimilarityForAttempt` for Member 4 |
| `grading/grading.listener.ts` | `exam.closed` → queue a check (dormant until Member 2 emits it) |
| `grading/grading.module.ts` | The new service and controllers (no new imports) |
| `ai-client/ai-client.service.ts` | `similarity()`; `post()` now takes any JSON body |
| `packages/contracts/src/grading.ts` | US-36 types, `SIMILARITY_THRESHOLD`, `similarAnswerCount` |
| `apps/web/.../SimilarAnswersPage.tsx`, `SimilarAnswerCaseCard.tsx`, `ShortAnswersPanel.tsx`, `GradingOverviewPage.tsx`, `grading-api.ts`, `grading-types.ts` | Real API. `grading-mock-data.ts` **deleted** (nothing used it any more) |
| Tests | `test/grading/similar-answer-routes.test.ts` (20 tests), `test/ai-client/ai-client.service.test.ts` (+2). The US-34/US-35 tests got a small `SimilarAnswersService` stub |
| Docs | `openapi.yaml`, `database.md` (pair lifecycle + Redis keys), `decisions.md` (G10), `ai-service.md`, `architecture.md` |

Nothing changed in `apps/ai/`: `/similarity` already does what we need.

### Definition of done
- [x] Pairs are listed side by side.
- [x] Success, 422, 401/403/404, 409 and failure (AI down, AI refuses, exam left review) tests.
- [x] DTOs validated; shared guards (`RolesGuard`, `ExamOwnerGuard`).
- [x] Notification: none needed. The reason is written in G10 point 7.
- [x] Docs updated.
- [ ] Escalate really opens a case (blocked on Member 4, below).
- [ ] G10 confirmed; committed; PR opened and reviewed.

### How to check
```bash
pnpm --filter @evalune/contracts build
cd apps/api && rm -rf dist/test-build && pnpm test    # 97 tests, all passing on 2026-12-05
pnpm --filter web build
```
By hand (`docker compose up`): you need an exam that is **Closed** with at least two short answers. Nothing in
the app closes an exam yet (Member 2), so set its status in the database. Then:
- **without `OPENAI_API_KEY`:** press "Check similar answers" → after ~70 s the "unavailable" notice appears;
- **with a key:** the pairs appear side by side → Dismiss moves one to the "Dismissed" tab → Escalate shows
  "Integrity review isn't available yet".

### Who we are waiting for (US-36)

**Member 4, ildaboun (Tech Lead, owns `integrity`).** Ask them:
1. **Add `IntegrityService.openCase(tx, { attemptId, source, similarityPairId })`** (S5, architecture.md). It
   doesn't exist on `main` or on any `feat/m4-*` branch (checked 2026-12-05).
2. **Decide how a pair maps to cases. This is a schema question.** A pair involves **two** students, but
   `IntegrityCase` has **one** `attemptId`, and `similarityPairId` is `@unique`, so only one case can point to
   a pair. Options: (a) drop the `@unique` and open one case per student (our TODO code is written for this), or
   (b) keep one case per pair and decide which student it belongs to, with the other student's report finding
   it through `listSimilarityForAttempt`.
3. **Use `GradingService.listSimilarityForAttempt(attemptId)`** in the integrity report (US-37).
4. **Review** the contracts change (`grading.ts`) and **confirm G10**.

**When `openCase` exists**, in `similar-answers.service.ts` → `escalate()`:
- uncomment the code under `TODO(Member 4, S5)` and delete the `throw` (and the `void dto` line);
- adjust the `openCase` loop to whatever they chose in point 2;
- add `IntegrityModule` to `grading.module.ts` imports and `IntegrityService` to the constructor. Watch for an
  import cycle: integrity may import Grading for `listSimilarityForAttempt`. If so, use `forwardRef`;
- in `test/grading/similar-answer-routes.test.ts`, change the "answers 501" test to expect 200 with
  `status: 'escalated'`, and check `openCase` was called and the audit entry written;
- in `openapi.yaml`, remove the `'501'` response of the escalate route;
- in `SimilarAnswersPage.tsx`, the `NOT_IMPLEMENTED` message in `errorText()` can go.

**Member 2, yslami (GitHub `yaasinslami`).** Ask them to:
1. **Emit `exam.closed`** (`{ examId }`, after the commit) when an exam's window ends, and add an
   `EXAM_CLOSED` constant to `apps/api/src/common/events.ts`. Our listener already listens for the string
   `'exam.closed'` (`EXAM_CLOSED_EVENT` in `grading.listener.ts`); switch to their constant when it exists.
2. (C7, done) `ExamSessionsService.getSubmittedAttempts(attemptIds)` (student and submit time) and
   `listAnswerIds(attemptId)` were added in the PR #102 review; please check them.

---

## 11. US-38: "Publish results"

> As a Teacher, I want to publish results.
> **Done when:** students are notified, and nothing is visible to them before.

Branch: **`feat/m3-results`**. Decision **G11** (Proposed) in `docs/decisions.md`.

### What was decided (with oafidi, 2026-12-05)
1. **When:** only while the exam is **In review** (strict `database.md`). ⚠️ Today no exam ever gets there,
   because Member 2's `markInReview` doesn't exist yet (see "Waiting for" below).
2. **What blocks publishing** (409, also shown as the page's checklist):
   - no submitted attempt;
   - a submitted answer with no grade at all (fix: "Regrade all QCM", or open the short-answer review);
   - a short answer whose grade is not confirmed (blank answers too, same as the US-35 "reviewed" count);
   - an open integrity case.
   Open similar-answer pairs (US-36) are only a **warning**: an escalated pair already becomes an integrity case.
   oafidi wasn't sure about this list, so it's my default. Change it in one place: `checks` in
   `loadSnapshot()` (the `blocking` flag).
3. **Who gets a result:** only **submitted** attempts (flagged ones too, since they are submitted). A student who
   never submitted gets no result and no notification.
4. **How the score is computed** (`results-scoring.ts`): total = sum of the final scores (an unanswered
   question = 0); max = frozen points of the questions **that attempt got** (question pools, E6);
   final = total − penalty, never below 0; a cancelled attempt is kept with final 0 and `cancelled = true`.
5. **Notification:** one per student with a result, category `result`, type `results.published`.
   Title "Results published: {exam}". Body "{Teacher} published the results for {exam}. Your score (and
   corrections) are available." Link `/student/results/{examId}`. That's the US-39 page: it isn't built yet,
   but the link will work as soon as it is.
6. **Visibility** (`score_only` / `score_and_corrections`) is **shown, not changed**, on this page: it's an exam
   setting owned by Member 2. The mock's "notify students" switch was removed, since the story requires notifying.

### Routes (all in `docs/api/openapi.yaml`, search `US-38`)
| Route | What it does |
| --- | --- |
| `GET /results/exams` | The teacher's Closed / In review / Results published exams |
| `GET /exams/{examId}/results/publication` | Checklist, score bands, visibility, notification preview. Writes nothing |
| `POST /exams/{examId}/results/publish` | Publishes (status change through `ExamsService.markResultsPublished`) |

Screens: `TeacherResultsIndex` → `ResultsIndexPage`; `TeacherResultsPublication` and
`TeacherResultsPublicationBlocked` → `ResultsPublicationPage` (the blocked look comes from the checklist). The
student side (`StudentNotifications`) is Member 1's notification center; we only send the notification.

### How publishing works, in plain words
`ResultsPublicationService.publish()` does everything in **one database transaction**:
1. lock the exam row (`SELECT … FOR UPDATE`, read only), so two clicks wait for each other;
2. read everything again (`loadSnapshot`): grades, attempts, integrity, similarity pairs, existing results;
3. if results already exist → return the first publication (`alreadyPublished: true`), with no new rows,
   audit or notification. `attempt_results.attempt_id` is unique as a last guard;
4. if a blocking check fails → 409 listing them;
5. ask Exams to set the status (`RESULTS_EXAM_STATUS.markResultsPublished`, see below);
6. write the `AttemptResult` rows, the audit entry `grading.results_published`, and the notifications
   (`notify(tx, …)`).
After the commit, `send()` pushes the notifications on the socket (N3). If anything fails, everything rolls
back and nobody is notified.

**Nothing is visible to students before:** students only ever see `AttemptResult` rows (US-39), and those are
written only by this publish. Grading screens are owner-only.

**The seam for Member 2.** The status change goes through an injected provider, `RESULTS_EXAM_STATUS`. In
production it's `ExamsService` (`markResultsPublished`: In review → Results published, 409 otherwise). The tests plug in a working fake, so the whole write path (rows, audit, notification after commit, no
second publication) is really tested.

### Files added or changed for US-38
| File | What it does |
| --- | --- |
| `grading/results-scoring.ts` | Pure rules: `computeAttemptResult`, `scoreBands` |
| `grading/results-publication.service.ts` | List, publication page, publish; `RESULTS_EXAM_STATUS` + the 501 stub; temporary integrity reads |
| `grading/results.controller.ts` | The 3 routes (`RolesGuard` teacher; `ExamOwnerGuard` on the exam routes) |
| `grading/grading.module.ts` | Imports `NotificationsModule`; registers the above |
| `packages/contracts/src/grading.ts` | `ResultsExamSummary`, `ResultsPublicationResponse`, `PublicationCheck`, `PublishResultsResponse`, … |
| `apps/web/src/features/results/` | `results-api.ts`; both pages on the real API; read-only visibility panel; `results-mock-data.ts` deleted |
| `apps/web/src/app/routes.tsx` | Merge only: `/teacher/results` added to the built pages |
| Tests | `test/grading/results-routes.test.ts` (13 tests), `test/grading/results-scoring.test.ts` (7) |
| Docs | `openapi.yaml` (3 routes + schemas + 501), `database.md` (how AttemptResult is computed, lifecycle row, sequence), `decisions.md` (G11) |

### Definition of done
- [x] Students are notified (in the publish transaction, pushed after the commit); nothing is visible before.
- [x] Success, 422 (bad id, bad `Idempotency-Key`), 401/403/404, 409 (not in review, each blocker, suspended
  organization), 501 and failure (rollback, no notification) tests.
- [x] Shared guards (`RolesGuard`, `ExamOwnerGuard`); `AppError`; audit log (G3).
- [x] Docs: `openapi.yaml`, `database.md`, `decisions.md` (G11).
- [ ] Really publishes in production: `markResultsPublished` added in the PR #105 review; still blocked on Member 2's
  `markInReview` (and closing exams, L1) to reach In review.
- [ ] G11 confirmed by the team; PR reviewed.

### Who we are waiting for (US-38)
Checked on 2026-12-05 with `git fetch` and
`git grep -nE "markResultsPublished|markInReview|getDecisions|hasOpenCases" $(git branch -r) -- apps/api/src`: none exists anywhere.

**Member 2, yslami (GitHub `yaasinslami`).** Ask for:
1. (Done in the PR #105 review) `ExamsService.markResultsPublished(tx, examId)`: In review → Results published,
   `resultsPublishedAt` set, 409 otherwise. Please check it.
2. **`ExamsService.markInReview(tx, examId)`** (L2). Without it no exam reaches In review, so publishing is never
   allowed. Same TODO as in US-35 (`ShortAnswerGradingService.setFinalGrade`).
3. (Nice to have, C7) read methods for exams/attempts/answers. We read them with Prisma (`TODO(Member 2, C7)`).

**Member 4, Tech Lead (ildaboun).** Ask for:
1. **`IntegrityService.getDecisions(examId)`** and **`hasOpenCases(examId)`** (`docs/architecture.md`). Until
   then, `loadIntegrity()` reads `integrity_cases` and `integrity_decisions` **read-only** (`TODO(Member 4, C7)`,
   the swap code is in the comment). We never write them.
2. **Review the contracts change** (`grading.ts`: the results types) and **confirm G11**.

**Member 1.** Review: `grading.module.ts` now imports `NotificationsModule`; we call only `notify()`.

### How to check
```bash
pnpm --filter @evalune/contracts build
cd apps/api && rm -rf dist/test-build && pnpm test     # 95 tests, all passing on 2026-12-05
pnpm --filter web build && pnpm typecheck
```
By hand, the page works today (checklist, bands, preview). The Publish button will answer the 501 notice
until Member 2's method exists, and it's only enabled for an In review exam.

### Next steps
1. oafidi: confirm the blocker list (point 2 above), then push `feat/m3-results` and open the PR.
2. US-39 (student results) goes on the same branch: `GET /students/me/results[/{examId}]` must read only
   `AttemptResult` rows, so nothing is visible before publication.

---

## 12. US-39: "See my score and corrections"

> As a Student, I want to see my score and corrections.
> **Done when:** score per question after publication.

Branch: **`feat/m3-results`** (same branch and PR as US-38, on purpose). Decision **G12** (Proposed) in
`docs/decisions.md`.

### What was decided (with oafidi, 2026-12-05)
1. **The rule:** a student sees a score or a correction **only when their `AttemptResult` exists**. Those rows are
   written only by the US-38 publish, so "nothing visible before publication" is true by construction. Before
   that, the API sends a state and **reads nothing else** (no grade, no question, no key). A test checks it.
2. **States** (`studentResultState()` in `student-results-view.ts`):
   - `pending`: I submitted, the exam isn't Results published yet → "Awaiting results";
   - `not_published`: I submitted, but the exam was **cancelled**, so results will never come;
   - `published`: my result. A **cancelled attempt** (integrity) shows final 0/max, a notice, and no question list;
   - another student's exam, an exam I never submitted, an unknown exam → **404** (never 403).
3. **`score_only` vs `score_and_corrections`** (E12, the exam's setting): both show, per question, the question
   text, the options, **my own answer** and my score. Only `score_and_corrections` adds the correct options, the
   reference answer and the teacher's comment. With `score_only` those fields are **absent** from the JSON.
   Never sent, whatever the setting: `aiScore`, `aiReason`, `aiConfidence`, `aiStatus`, `autoScore`, grading notes,
   other students' ids.
4. **The list** shows every exam I submitted: published ones with my final score, the others as a state only.
5. **PDF:** made **on request** with `pdfkit` (new dependency in `apps/api`, pinned `0.17.2`), from the same
   published detail as the page, so it can never show more than the page. No job and no `File`: saving one would
   need a new `FilesService` method (Member 1). `renderResultReport()` is a pure function, so **US-40's export job
   can reuse it** and save the bytes as a `File` (G6). Limit: pdfkit's built-in fonts only cover Latin text; for
   Arabic titles or answers, embed a TTF font later.
6. **Not built, though in the design:** "Passed" (there is no pass mark in the data model), "Class average"
   (other students' data) and an overall "Teacher comment" (no such field; comments are per question).
7. **No notification, no audit:** reading your own result changes nothing for anyone.

### Routes (all in `docs/api/openapi.yaml`, search `US-39`)
| Route | What it does |
| --- | --- |
| `GET /students/me/results` | My submitted exams, with a score once published |
| `GET /students/me/results/{examId}` | `{ state, exam, submittedAt }` before publication; score + questions after |
| `GET /students/me/results/{examId}/report.pdf` | The PDF of the published detail; 404 before publication |

All three: `RolesGuard` with `@Roles('student')`, `ParseUuidPipe` on `examId` (422).

### How it works, in plain words
`StudentResultsService.detail()` finds **my** attempt with `examId + studentId` (the only way in, so another
student's attempt can't be reached). Not found or not submitted → 404. Then:
- no `AttemptResult` → return the state, stop;
- cancelled → the score, no questions;
- otherwise → the questions that attempt got (`attempt_questions`, in its order, options in the order I saw
  them; all exam questions if none were recorded, the same rule as `maxScore`), from the frozen copy
  (`loadExamQuestions`), with my answers and only `finalScore` + `comment` of each grade. `toStudentQuestion()`
  adds the key/reference/comment only for `score_and_corrections`.

### Files added or changed for US-39
| File | What it does |
| --- | --- |
| `grading/student-results-view.ts` | Pure rules: `studentResultState`, `toStudentQuestion` (the visibility filter) |
| `grading/student-results.service.ts` | `list`, `detail`, `publishedDetail` (read-only; `TODO(Member 2, C7)` on exam/attempt/answer reads) |
| `grading/student-results.controller.ts` | The 3 routes; `reportFileName()` (ASCII file name) |
| `grading/result-report.ts` | `renderResultReport()` with pdfkit (reusable by US-40) |
| `grading/grading.module.ts` | Registers the above |
| `grading/results-publication.service.ts` | Small US-38 fix: `publishedAt()` now prefers the frozen rows' instant over `exam.resultsPublishedAt` (they could differ by a millisecond; this made a US-38 test flaky) |
| `packages/contracts/src/grading.ts` | `StudentResultSummary`, `StudentResultDetail` (`Pending` / `Published`), `StudentResultQuestion`, … |
| `apps/web/src/features/results/` | `StudentResultsPage`, `StudentResultPage` (all states), `StudentResultQuestionList`, `student-results-api.ts`, `student-results-format.ts` |
| `apps/web/src/app/routes.tsx` | Two route lines (`student/results`, `student/results/:examId`) + `BUILT_PATHS`. Member 4's file: registration only |
| `apps/api/package.json`, `pnpm-lock.yaml` | `pdfkit` 0.17.2, `@types/pdfkit` 0.17.7 (dev) |
| Tests | `test/grading/student-results-routes.test.ts` (11), `test/grading/student-results-view.test.ts` (5) |
| Docs | `openapi.yaml` (3 routes + schemas), `database.md` (student results paragraph), `decisions.md` (G12), `authorization-matrix.md` (404 rule) |

### Definition of done
- [x] Score per question after publication; state only before (tested: nothing but `attempt` is read before).
- [x] Leak tests: before publication, another student (404), never submitted (404), `score_only` hides the key,
  reference answer and comment, no AI/auto-score fields anywhere, grades selected with `finalScore`/`comment` only.
- [x] Success, 422 (bad id), 401/403 (signed out, teacher, admin), failure (database down → plain 500) tests.
- [x] Shared guards (`RolesGuard`), `AppError`, `ParseUuidPipe`. No request body, so no DTO to validate (only the path id).
- [x] Notification: none needed (reading your own result changes nothing); written in G12.
- [x] Docs: `openapi.yaml`, `database.md`, `decisions.md` (G12), `authorization-matrix.md`.
- [ ] Seen working end to end: needs a published exam, so it waits on Member 2 (same as US-38).
- [ ] G12 and the pdfkit dependency confirmed by the team; PR reviewed.

### Who we are waiting for (US-39)
Checked on 2026-12-05: `markResultsPublished` / `markInReview` exist on no branch.

**Member 2, yslami (GitHub `yaasinslami`).** The same two methods as US-38 (`markInReview`, then
`markResultsPublished`). Until then no exam is ever published, so students only ever see "Awaiting results".
US-39 itself needs nothing new from them. Nice to have (C7): read methods for attempts, attempt questions and
answers, to replace the Prisma reads marked `TODO(Member 2, C7)` in `student-results.service.ts`.

**Member 4, Tech Lead (ildaboun).** Ask to:
1. review and confirm **G12**;
2. accept the new dependency **pdfkit** (and say whether US-40 should reuse it);
3. review the contracts change (`grading.ts`) and the **two route lines in `apps/web/src/app/routes.tsx`** (their folder).

**Member 1.** Nothing needed now. If the team prefers the G6 way (a job that saves the PDF as a `File`), ask
for a `FilesService` method that saves server-made bytes (purpose `export`, owner, 24 h expiry).

### How to check
```bash
pnpm install                                           # pdfkit is new
pnpm --filter @evalune/contracts build
cd apps/api && rm -rf dist/test-build && pnpm test     # 111 tests, all passing on 2026-12-05
pnpm --filter web build && pnpm typecheck
```
By hand: sign in as a student who submitted an exam: `/student/results` lists it as "Awaiting results" and the
detail page says so. A published result can't be seen by hand until Member 2's method exists (the US-38 publish
answers 501). The pages were built and type-checked but **not yet looked at in a browser**.

### Next steps
1. oafidi: look at `/student/results` in the browser (US-39 is committed; fix anything found in a new commit).
2. Push `feat/m3-results` and open one PR for US-38 + US-39; ask Member 4 (G11, G12, pdfkit, routes) and
   Member 2 (the two methods) to review.
3. ~~US-40 (statistics and exports)~~: built on `feat/m3-analytics`, see [`../analytics/README.md`](../analytics/README.md). It reuses `computeAttemptResult()` and `loadExamQuestions()` from this module (imported, nothing moved). The PDF export is a class summary in the same pdfkit style; `renderResultReport()` stays the student report.

---

## 13. Pages brought back to the design (2026-12-05)

The overview had drifted from the design (`TeacherGradingOverview`). An uncommitted rewrite, made before US-34,
had replaced the four-number strip, the Short answers / Integrity / Next panels with two plain boxes, and US-34
kept it. Now on `feat/m3-grading`, matching the screenshots again:

- **Grading index:** "N answers need review in <exam>." when they are all in one exam.
- **Overview:** the strip (Submitted, Auto-graded "X of Y questions", Short answers to review, Integrity cases),
  then Choice questions | Short answers ("Q3 and Q8 · 34 answers") / Integrity | Next. The key warning reads
  "Only 8% chose the keyed answer, while 81% chose option C." "Go to results publication" is enabled once every
  short answer is reviewed and no integrity case is open, and links to `/teacher/exams/{id}/results` (US-38).
- **QCM page:** a warning bar "Possible answer-key error on Q4" with **Change key to C** (single-answer questions),
  the correct-rate chart (click a bar to show that question; "View as table"), and the distribution with options
  shown as **A, B, C…**. The required reason is asked for in the confirmation dialog. **Regrade all QCM** moved
  into the exam's "···" menu.
- **Short-answer page:** **0–N score buttons** (a number input only for decimal or more than 10 points),
  "Accept 4/4 [A]", the shortcuts line (A, 0–N, ← →), the reference answer collapsed, "Prev / Next", and no
  extra banner when the AI is down: the design's notice is in the Suggestion panel. "Ask the AI again" and
  "Try again" (a failed suggestion while the AI is back) stay, because US-35 needs them.

**API:** `GET /exams/{examId}/grading` now also returns `shortAnswerQuestionNumbers`, `integrityCaseCount` and
`integrityCases` (`[{ id, attemptId, studentName, label }]`). The label is `SIMILAR_ANSWERS` for a case opened from
a similarity pair, else the latest counted violation (`FULLSCREEN_EXIT`, …). `grading/integrity-preview.ts` reads
Member 4's `integrity_cases` / `integrity_events` **read-only** (the same rule as the US-38 blocker), marked
`TODO(Member 4, C7)`. **Ask Member 4** for `IntegrityService.listOpenCases(examId)` to replace it. There is no
"Decide" link: Member 4's per-student report (US-37) has no route yet, and there is no teacher integrity index
(decision E20). The US-38 checklist's "Fix" for open cases opens this overview.

Not seen in a browser yet: the running Docker stack is built from another branch.

### Suggestions stream automatically (2026-12-05)
Asked for by the person testing: "every time I click Next I need to see the suggestion automatically; 'unavailable'
only when the AI service has a problem". Now:
- Opening an answer **without a ready suggestion** (failed, or still in the queue) **streams one at once**, with no
  click. The reason appears word by word, exactly like "Ask the AI again". A ready suggestion shows at once, with no
  new AI call.
- **Next / Prev during a stream stops it** (the server keeps the previous suggestion), and the new answer starts its own.
- **"Suggestion unavailable" only when the AI service fails or is down.** A rate limit (429) waits for
  `Retry-After` and tries again by itself. A busy answer (409: another tab is streaming it) checks again after 3 s.
  A question without a reference answer (422) says to grade by hand, with no "Try again". While the AI is down the
  page checks every 5 s, and streams as soon as it is back ("Suggestions will return automatically").
- Server: `startSuggestionStream` now accepts a suggestion that is **pending** (in the queue). Whichever ends first
  is saved, and the stream saves last, so the reason the teacher watched is the one kept. The JSON "queue it" form still
  answers 409 while pending. **Rate limit: 10 → 30 per teacher per minute**, so clicking through answers fits.
- Each automatic stream is one OpenAI call. Decision G9 in `docs/decisions.md` records the change. oafidi should
  confirm it (cost).

