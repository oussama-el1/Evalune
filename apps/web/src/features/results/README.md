# results

Owner: Member 3

Teacher (US-38) and student (US-39) results pages. Design: `reference/figma-make/src` (see `docs/ownership.md`).
How they work and what's left: `apps/api/src/modules/grading/README.md`, sections 11 and 12.

| Page | Route | Design screens |
| --- | --- | --- |
| `ResultsIndexPage` | `/teacher/results` | TeacherResultsIndex |
| `ResultsPublicationPage` | `/teacher/exams/:examId/results` | TeacherResultsPublication, TeacherResultsPublicationBlocked |
| `StudentResultsPage` | `/student/results` | StudentResultsList |
| `StudentResultPage` | `/student/results/:examId` | StudentResultPending, StudentResultNotPublished, StudentResultDetail (one page, chosen by `state`) |

The student pages show only what the API sends: before publication that is a state, never a score.
