# Analytics module: handoff notes (US-40)

Owner: Member 3 (oafidi). Last updated: 2026-12-06.

> As a Teacher, I want to see statistics and export PDF / CSV.
> **Done when:** charts with filters; files download correctly.

Branch: **`feat/m3-analytics`**, merged with `main` (US-34 to US-39 are on `main`: #99, #102, #105). Decision **G13** (Proposed) in `docs/decisions.md`. The grading handoff
(`../grading/README.md`) explains US-34 to US-39, which this module reads from.

**Read this before you change anything here.**

---

## 1. What was decided (with oafidi, 2026-12-05)

| Question | Decision |
| --- | --- |
| Which scores? | The published `AttemptResult` rows when they exist. Before publication, the **live grades** (same total rule as US-38), and the response says `provisional: true`; the page shows a "Provisional" notice |
| Pass rate? | No pass mark exists in the data model, so **passed = final ≥ 50% of that attempt's maximum** (`ANALYTICS_PASS_RATIO` in contracts) |
| Charts | oafidi answered "I don't know", so these are my defaults: headline numbers (average, median, range, pass rate with change vs previous exam, average time, integrity alerts); score distribution (ten 10% bands); trend of the teacher's exams in the same group vs their running average; hardest questions (correct rate, average, discrimination) |
| Filters | Also my default: **group + dates** on the index and on the trend; **attempts** (`all` = cancelled left out, `exclude_flagged`, `include_cancelled`) on the exam page. Exports use the filters on screen. No question-type filter |
| Formats | **PDF + CSV** only. `json`/`xml` answer 422 "not available yet" (bonus module) |
| CSV | One row per student: name, email, status, submitted at, time spent, Q1…Qn, total, max, penalty, final, %, passed, alerts. UTF-8 with BOM; formula-like cells (`= + - @`, tab, CR) get a leading `'` |
| PDF | Class summary: headline numbers, distribution bars, 5 hardest questions, each student's final score. pdfkit, like US-39 |
| Notification | **None stored.** An export only concerns the teacher who asked (N9), so the page shows a toast when it is ready |
| 24-hour cleanup | **Ours.** The expiry is on our table, and `FilesService.delete` already exists. A 15-minute timer does it |

The design's "Department" line has no data source; it became "Running average" (the teacher's own exams).

## 2. Routes

| Route | What it does |
| --- | --- |
| `GET /analytics/exams?group&from&to` | My Closed / In review / Results published exams, newest first, with average, pass rate, `provisional` |
| `GET /exams/{examId}/analytics?attempts&from&to` | Everything the exam page shows. 409 before Closed |
| `POST /exams/{examId}/exports` `{ format, filters? }` | 202 + the job. The same export still waiting is returned instead of a new one |
| `GET /exports/{exportId}` | Progress, `failed` + message, or `ready` + a fresh signed `downloadUrl` (10–20 min) |

Guards: `RolesGuard` (teacher) everywhere; `ExamOwnerGuard` on the two exam routes (another teacher's exam = 404,
suspended organization = 409 on the POST). `GET /exports/{id}` checks "the one who asked" by hand (404 otherwise).
`/students/me/results/{examId}/report.pdf` is US-39, not rebuilt.

Screens: `TeacherAnalyticsIndex` → `apps/web/src/features/analytics/pages/AnalyticsIndexPage.tsx`;
`TeacherExamAnalytics` → `ExamAnalyticsPage.tsx`; the export panel → `apps/web/src/features/exports/`.

## 3. How it works, in plain words

**Statistics.** `loadExamScores()` (`analytics-data.ts`) reads, for one or many exams at once: the submitted attempts,
their grades, the frozen questions, any published results and integrity decisions, and the alert counts. For each
attempt it takes the frozen `AttemptResult` if there is one, else it computes the total with the US-38 function
`computeAttemptResult()` (imported, not copied). `AnalyticsService` then filters the attempts (`selectAttempts`) and
works out the numbers with the pure functions in `analytics-math.ts`. Nothing is written.

Other modules' data comes through their services where one exists: the frozen questions through
`GradingDataService` (`ExamsService.frozenSelection`), the answers through `ExamSessionsService.listAnswers`, the
student counts through `InvitationsService.countEligible`. The rest is still read directly, each place marked `TODO`
with the method it needs (section 5).

**Exports.** `POST` saves an `ExportJob` (`queued`) and an audit entry in one transaction, then puts the job id on the
Redis queue `export`. That's the same `AiJobQueue` the AI suggestions use (generic: ids only, retries, recovery at
start). No second queue system. The worker (`ExportsService.run`):
1. marks the job `processing`;
2. gets the same data as the page, with the filters stored on the job, plus student names and emails
   (`UsersService.getSummaries`);
3. renders the bytes (`export-csv.ts` or `export-pdf.ts`);
4. in one transaction: saves the bytes as a `File` (purpose `export`, owner = the teacher) **through the seam**, and
   marks the job `ready` with `expiresAt = now + 24 h`.

If it fails twice (or at once for a non-retryable error), `markFailed` sets `failed` with a message for the teacher.
Internal errors are never shown. The page polls every 2 s, shows a toast when ready, and asks for a fresh link when
"Download" is clicked (links only live 10–20 min).

**Cleanup.** `ExportCleanupService` runs every 15 min: for every job past `expiresAt` that still has a file, it calls
`FilesService.delete(requestedById, fileId)`. `file_id` is `SetNull`, so the job row stays and the API says `expired`.

## 4. ⚠️ What doesn't work yet, and why

**Every export ends `failed` today** with "Saving export files isn't available yet (waiting for the files module).
Your data is unchanged." That's on purpose: `FilesService.createGenerated` (Member 1) doesn't exist (checked
2026-12-05 with `git fetch` + `git grep -n createGenerated $(git branch -r) -- apps/api/src`: nothing).
The rest of the flow is built and tested with a fake store: generating the bytes, the transaction, `ready`, the link,
expiry and cleanup.

**Swap when it exists** (`export-file-store.ts` has the same note):
1. `analytics.module.ts`: replace `{ provide: EXPORT_FILE_STORE, useClass: PendingExportFileStore }` with
   `{ provide: EXPORT_FILE_STORE, useExisting: FilesService }`;
2. delete `PendingExportFileStore` and `ExportStorageUnavailableError` in `export-file-store.ts`, and the
   `instanceof ExportStorageUnavailableError` branch in `ExportsService.markFailed`;
3. in `test/analytics/exports-routes.test.ts`, the "ends failed … createGenerated is missing" test goes (the others
   already use a working store);
4. in `openapi.yaml` (`GET /exports/{exportId}`) and `decisions.md` G13 point 6, remove the "until Member 1…" sentence.

Their method must accept our `tx` (the File row and `ready` are one transaction) and return `{ id }`. The
`originalName` it stores is what the page shows as the file name.

**Not seen in a browser yet.** The pages build and typecheck, but the running Docker stack was built from another
branch, and seeing them needs a closed exam with grades. To do: `docker compose up --build`, close an exam, open
`/teacher/analytics`.

## 5. Who we are waiting for

Names and GitHub accounts: root `README.md` ("Team Information") and `docs/ownership.md`.

**Member 1, oel-hadr** (files, users, invitations). Ask for:
1. **`FilesService.createGenerated(tx, ownerId, 'export', name, mimeType, data: Buffer): Promise<{ id }>`**, as
   already written in `docs/architecture.md` (files table): write the bytes under `UPLOADS_DIR/export/…` and the
   `File` row inside our transaction. Then do the swap in section 4.
2. A review of `docs/architecture.md`: I added `delete(userId, fileId)` and `getInfo(userId, fileId)` to their files
   table, because analytics calls both (cleanup, and a ready export's name, size and link). And: analytics imports
   `FilesModule` and `UsersModule` (`getSummaries`, for names and emails in the CSV).
3. Confirm the 24 h cleanup stays with us (G13 point 8). Their own F6 "unlinked uploads" cleanup is a different job.

**Member 4, ildaboun** (access-control, integrity). Ask for:
1. **`GET /admin/statistics`** is theirs (openapi: `x-owner: Member 4`, `x-module: access-control`). We built the
   read method they need: **`AnalyticsService.platformStatistics({ from?, to? })`** (exported by `AnalyticsModule`).
   It returns exam counts by status, submitted attempts, published results and their average %, with no names. They
   import `AnalyticsModule` and call it. If the `AdminPlatformStatistics` design needs more numbers, they tell us.
2. **`IntegrityService.countAlerts`** is on their unmerged branch `origin/feat/m4-integrity-alerts`. Until it is in
   `main`, `analytics-data.ts` counts `integrity_events` read-only with the same filter (`TODO(Member 4, C7)`); it
   also reads `integrity_decisions` (same as US-38). Swap both when `countAlerts` and `getDecisions` exist.
3. **Review**: the contracts change (`packages/contracts/src/analytics.ts`), **G13**, and the reuse of pdfkit and of
   `AiJobQueue` for a non-AI queue (B5).

**Member 2, yslami (GitHub `yaasinslami`).** Nothing blocking. Still read directly (`TODO(Member 2, C7)`): the
exam rows (`ExamSummary` has no `ownerId` or `group`, needed for the group filter and the trend), the submitted
attempts with the questions each one received, and the platform-wide counts for `platformStatistics`. Swap for their
read methods when they exist. `markResultsPublished` is on `main` (#105); without `markInReview`, a Closed exam can't
reach In review, so its numbers stay "provisional" until published (which is why live numbers were chosen).

## 6. Files

| File | What it does |
| --- | --- |
| `analytics-math.ts` | Pure: mean, median, 10% bands, pass (50%), discrimination, time spent |
| `analytics-data.ts` | `loadExamScores` (batched reads, published or live), `selectAttempts`, alert counts (temporary read) |
| `analytics.service.ts` | Index, exam page, trend, `exportData`, `platformStatistics` (Member 4), `loadExam` (409 rule) |
| `exports.service.ts` | Create (dedupe, audit, queue), get (owner check, link), worker, `markFailed`, recovery at start |
| `export-csv.ts` / `export-pdf.ts` | The two renderers (pure) |
| `export-file-store.ts` | The seam for Member 1 (`EXPORT_FILE_STORE`, `PendingExportFileStore`) |
| `export-cleanup.service.ts` | The 24 h cleanup timer |
| `analytics.controller.ts`, `dto/` | Three controllers; filters and export body validation |
| `packages/contracts/src/analytics.ts` | Response and request types, `ANALYTICS_PASS_RATIO`, `AVAILABLE_EXPORT_FORMATS` |
| `apps/web/src/features/analytics/` | Real API; filters bar; recharts distribution + trend (each with "Show as table"); mocks deleted |
| `apps/web/src/features/exports/` | `exports-api.ts`, `useExportJob` (poll + toast), `ExportPanel` |
| Tests `apps/api/test/analytics/` | `analytics-math` (5), `export-csv` (4), `analytics-routes` (11), `exports-routes` (11); `analytics-test-app.ts` is the shared fake app |

Chart colours: `--chart-1`/`--chart-2` in `analytics.css`. The design's evergreen/ocean pair failed the colour checks
(too dark, too close to tell apart), and oxide/signal are status colours, so the pair is blue/orange, validated
for light and dark.

## 7. Definition of done

- [x] Charts with filters (distribution, trend, hardest questions; group, dates, attempts).
- [x] Files are generated correctly (CSV bytes and PDF checked in tests). ⚠️ They **download** only once Member 1's
  `createGenerated` exists (section 4).
- [x] Success, 422 (dates, `from > to`, bad scope, unknown params, json/xml, body shape, bad ids, Idempotency-Key),
  401/403 (signed out, student, admin), 404 (other teacher, other teacher's export), 409 (draft, suspended
  organization) and failure tests (database down → plain 500, storage missing → failed, generic error hidden).
- [x] DTOs validated; `RolesGuard` + `ExamOwnerGuard`; `AppError`; audit `analytics.export_requested`.
- [x] Notification: none, written in G13 (toast only).
- [x] Docs: `openapi.yaml` (4 routes, schemas, parameters), `database.md` (statistics, export lifecycle),
  `decisions.md` (G13), `architecture.md` (analytics + files rows), `authorization-matrix.md`.
- [ ] Seen in a browser; G13 confirmed; PR reviewed; Member 1's method (then really downloads).

## 8. How to check

```bash
pnpm --filter @evalune/contracts build
cd apps/api && rm -rf dist/test-build && pnpm test      # 142 tests, all passing on 2026-12-05 (111 + 31 US-40)
pnpm --filter @evalune/web build:web && pnpm --filter @evalune/web typecheck
```

Only the analytics tests:
```bash
cd apps/api && npx tsc -p tsconfig.test.json && node --test dist/test-build/test/analytics/*.test.js
```

## 9. Next steps

1. oafidi: look at `/teacher/analytics` and an exam's Analytics tab in the browser; check the charts and filters.
2. Done: committed on `feat/m3-analytics`, merged with `main`, and moved onto the Exams / ExamSessions /
   Invitations services where they exist.
3. Push and open the PR; ask Member 4 (contracts, G13, pdfkit, queue) and Member 1 (files rows, modules) to review.
4. Send Member 1 the `createGenerated` request and Member 4 the `platformStatistics` note (section 5).
