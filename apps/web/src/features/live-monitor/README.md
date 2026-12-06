# live-monitor

Owner: Member 2

Pages, components and hooks for this feature. Port the screens from
`reference/figma-make/src` (see `docs/ownership.md` and `docs/design-handoff.md`).

Built:

- `/teacher/live` (`TeacherLiveSessions.tsx`): exams open now or starting today (design `TeacherLiveSessions`,
  decision E19). `live-sessions-data.ts` filters the invitations index loader; the layout is the shared
  `components/exam/ScopedExamList.tsx`.
- `/teacher/exams/:examId/room-code` (`TeacherProjectorRoomCode.tsx`): the projector room code (US-32). It is a
  full-screen page outside the app frame (no sidebar or top bar), like the design.
- `/teacher/exams/:examId/monitor` is a coming-soon page until the live monitor (US-30) is built.
