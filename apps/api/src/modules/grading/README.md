# Grading module: handoff notes

Owner: Member 3 (oafidi). Branch: `feat/m3-grading`. Last updated: 2026-12-04.

This file is for the next person (or the next Claude session) who works on grading. It explains what the
code does in plain words, what is finished, what is waiting on other people, and what to do next.
**Read it before you change anything in this module.**

---

## 1. The issue: US-34 "Get QCM corrected automatically"

> As a Teacher, I want to get QCM corrected automatically.
> **Done when:** scores exist as soon as the student submits.

A QCM is a multiple-choice question. There are two kinds:
- `qcm_single`: one correct option (radio buttons);
- `qcm_multiple`: one or more correct options (checkboxes), optionally with `partialCredit`.

Short answers (`short`) are **not** part of US-34. The AI suggests their scores in US-35.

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
- US-35 short-answer AI review, US-36 similar answers, US-38 publish results, US-39 student results. The
  overview page dropped its short-answer, integrity and "next step" panels; add them back with US-35.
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
- The US-34 work is committed on `feat/m3-grading` as `feat(grading): grade QCM on submit and add the QCM summary and regrade (US-34)`. It is **not pushed** and has **no PR** yet.
- Next steps: push the branch, open a PR to `main`, and ask Member 4 (contracts) and Member 2 (ExamsModule import) to review it.
- `members_tasks.md` at the repo root is untracked and was left out on purpose. Check what it is.
