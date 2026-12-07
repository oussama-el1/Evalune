# invitations

Owner: Member 1

Pages, components and hooks for this feature (see `docs/ownership.md`).

Built:

- `/exam/:code` (`JoinExamPage.tsx`): the public join page (US-08, US-09). Design `PublicJoinByLink`.
  `join-view.ts` decides which
  message and buttons to show from the API answer and the signed-in account; the server decides
  who may join.
- `/teacher/exams/:examId/invitations` (`ExamInvitationsPage.tsx`): the teacher's page (US-07,
  US-08, US-10). Design `TeacherExamInvitations`.
  Panels: `InviteByEmailPanel`
  (paste checked by `email-paste.ts`), `OpenLinkPanel`, `StudentsPanel` (row rules in
  `invitation-rows.ts`). Reached from the exam tabs and from `/teacher/invitations`.
- `/teacher/invitations` (`TeacherInvitationsIndex.tsx`): the teacher's Open, Published and Draft exams, each
  with **Manage** (US-10, decision I38). Design `TeacherInvitationsIndex`.
  `invitations-index-data.ts`
  reads Member 2's exam list (`status=open`, then `status=published`, then `status=draft`, every page) and orders it. The page layout is
  the shared `components/exam/ScopedExamList.tsx`, also used by `/teacher/live`.
