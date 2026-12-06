# search

Owner: Member 2

Pages, components and hooks for this feature. Port the screens from
`reference/figma-make/src` (see `docs/ownership.md` and `docs/design-handoff.md`).

Built:

- `/teacher/exams` (`exams-index/`): the teacher's exams index (US-20B).
- `/teacher/questions` (`question-bank/`): the question bank.
- `/teacher` (`teacher-dashboard/`): the teacher dashboard (design `TeacherDashboard` in
  `reference/figma-make/src/features/teacher-organization/workspace.tsx`, decision E18). `teacher-dashboard-data.ts` reads the exams list (Open and Published through the invitations index
  loader, then the newest drafts); `teacher-dashboard-samples.ts` holds the labelled sample data for
  Awaiting review and Live alerts until grading and integrity alerts exist.
