# Analytics module

Owner: Member 3. Exam statistics for teachers, platform statistics for admins, live updates of both, and PDF
and CSV exports. Story US-40; decisions G6 and G13 in `docs/decisions.md`.

## Rules

| Topic | Rule |
| --- | --- |
| Scores | The published `AttemptResult` rows when they exist. Before publication, the live grades with the same total rule as publishing, and the response says `provisional: true` |
| Pass rate | Passed = final score ≥ 50% of that attempt's maximum (`ANALYTICS_PASS_RATIO` in contracts) |
| Charts | Headline numbers (average, median, range, pass rate and its change, average time, alerts), score distribution in ten 10% bands, outcomes donut, trend of the teacher's exams in the same group against their running average, hardest questions |
| Filters | Group and dates on the index and the trend; `attempts` (`all` leaves cancelled attempts out, `exclude_flagged`, `include_cancelled`) on the exam page. Exports use the filters on screen |
| Exports | PDF class summary and CSV grade sheet (one row per student, UTF-8 with BOM, formula-like cells neutralised). No notification: only the requester is concerned (N9), the page shows a toast |
| Cleanup | Export files are deleted 24 hours after they are ready; the job row stays and reads `expired` |

## Routes

| Route | Who |
| --- | --- |
| `GET /analytics/exams?group&from&to` | Teacher: their Closed, In review and Results published exams |
| `GET /exams/{examId}/analytics?attempts&from&to` | Exam owner; `409` before the exam is Closed |
| `POST /exams/{examId}/exports` | Exam owner; `202` with the job, or the same job still waiting |
| `GET /exports/{exportId}` | The teacher who asked: progress, `failed` with a message, or `ready` with a signed download link |
| `GET /analytics/live` | Teacher (own exams) or admin (all): Server-Sent Events saying which exam changed |
| `GET /admin/statistics?from&to` | Admin: platform counts and series, no names |

## How it works

**Statistics.** `loadExamScores()` (`analytics-data.ts`) loads one or many exams at once: the frozen questions
(`GradingDataService`), the submitted attempts and answers (`ExamSessionsService`), the grades and published
results, and the integrity decisions and alert counts. `AnalyticsService` filters the attempts and computes the
numbers with the pure functions in `analytics-math.ts`. Nothing is written. Exam rows come from
`ExamsService.listForReports` and `getReportInfo`; student counts from `InvitationsService.countEligible`.

**Platform statistics.** `platform-series.ts` builds the per-day, week or month series from
`UsersService`, `OrganizationsService`, `ExamsService` and `ExamSessionsService`; the admin dashboard reuses its
account growth.

**Live updates.** `AnalyticsLiveService` listens to `attempt.submitted`, `grading.scores-changed`,
`integrity.alert` and `exam.closed`, and tells the open pages which exam changed (the first change at once,
further changes within 300 ms as one follow-up, a ping every 25 s). The stream never carries scores: the page
refetches its usual guarded routes. The web hook reconnects after 5 s and refreshes every 10 s while the stream
is down.

**Exports.** `POST` saves an `ExportJob` and the audit entry in one transaction, then queues the job id on the
shared Redis job queue. The worker (`ExportsService.run`) renders the CSV or PDF with the page's data and saves it
as a `File` (purpose `export`) through `FilesService.createGenerated`, in the same transaction that marks the job
`ready`. `ExportCleanupService` deletes expired files every 15 minutes.

Integrity decisions and alert counts are read from the integrity tables until the integrity module exposes
them as methods.

## Files

| File | Role |
| --- | --- |
| `analytics.controller.ts` | Teacher, export, live and admin statistics routes |
| `analytics.service.ts` | Index, exam page and platform statistics |
| `analytics-data.ts`, `analytics-math.ts` | Score loading and pure statistics |
| `analytics-live.service.ts` | The live stream |
| `platform-series.ts` | Platform series and account growth |
| `exports.service.ts`, `export-csv.ts`, `export-pdf.ts`, `export-file-store.ts`, `export-cleanup.service.ts` | Export jobs, rendering, storage and cleanup |

## Checking it

`pnpm --filter @evalune/api test` runs `apps/api/test/analytics/`. For data to look at,
`pnpm --filter @evalune/api exec tsx prisma/seed-analytics-qa.ts` adds a QA school with a teacher, an admin,
six students and two closed exams (safe to run twice).
