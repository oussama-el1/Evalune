# Question import

Owner: Member 3

The exam wizard's "Import upload" and "Import preview" steps (US-12 to US-15). The browser reads CSV files
and template DOCX files (`parsers/`), turns each question into the question editor's draft (`import-row.ts`)
and keeps the preview in `sessionStorage` (`import-storage.ts`). Rows are checked with Member 2's
`validateDraft`, edited with Member 2's `QuestionForm` in a `Drawer`, and saved with
`POST /exams/{examId}/import-questions`, which creates them and adds them to the exam in one transaction.

Word files must follow the template; other layouts are refused (no AI reading). Formats, statuses and limits:
`docs/features.md#exam-import-from-docx-and-csv`. Decisions IM1 to IM5 in `docs/decisions.md`.
