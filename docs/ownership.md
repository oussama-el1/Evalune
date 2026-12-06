# Ownership

Work is split by feature, not by layer. Each member owns complete features: the React pages and the
backend (NestJS module, tables and tests).

Owning a feature means you build it and you review every change to it. Other members use your
exported service or your API instead of editing your code.

## Team roles

| Member | Team role | Responsibilities | Owns |
| --- | --- | --- | --- |
| Member 1 | Product Owner + developer | Keeps the backlog, sets priorities, accepts finished features | Accounts, organizations, invitations, notifications, files |
| Member 2 | Project Manager / Scrum Master + developer | Runs meetings, keeps the board and deadlines, removes blockers | Exam builder, publishing, live exam, live monitor, search |
| Member 3 | AI/ML Lead + developer | Chooses and tests AI models, owns the Python service | File import, AI correction, results, statistics, exports |
| Member 4 | Tech Lead + developer | Sets up the project, decides technical rules, reviews risky PRs | Infrastructure, permissions, anti-cheating, location check |

Members 1 and 2 own the Prisma schema: they design the data model and review every table change.
Member 4 reviews anything touching sockets, auth or Docker.

## Code ownership

| Member | Backend modules (`apps/api/src/modules/`) | Frontend features (`apps/web/src/features/`) | Other |
| --- | --- | --- | --- |
| Member 1 | `auth`, `users`, `organizations`, `invitations`, `notifications`, `files` | `auth`, `account`, `organizations`, `invitations`, `notifications`, `files`, `public` (welcome, legal, help and system pages) | `apps/api/prisma/` (with Member 2) |
| Member 2 | `questions`, `exams`, `exam-sessions` | `question-editor`, `exam-settings`, `publishing`, `live-exam`, `live-monitor`, `search` | `apps/api/prisma/` (with Member 1) |
| Member 3 | `import`, `grading`, `analytics`, `ai-client` | `import`, `ai-correction`, `results`, `analytics`, `exports`, `assistant` | `apps/ai/` |
| Member 4 | `access-control`, `integrity`, `location` | `admin`, `secure-exam`, `location`, `integrity-reports`, `apps/web/src/app/` | `apps/api/src/common/`, `packages/`, `infra/`, `docker-compose.yml` |

`packages/contracts` is shared. Each member owns the files of their own domain, and Member 4 reviews
all changes to it. When you open a pull request, ask the owner of each area you touched to review it.

## Work breakdown per member

The backlog from the specification. Tick an item here, or move it to the board, when it is merged.

### Member 1: accounts, organizations, invitations

Frontend

- [x] Sign-up, login, logout pages (US-01, US-02)
- [x] Profile page with edit form and avatar upload (US-03)
- [x] Contacts list with add, remove and online dot (US-04)
- [x] Organization pages: create, members list, invite teachers, change role, remove (US-05, US-06)
- [x] Exam invitation page: paste emails, copy the open link, approval list, status per student, resend, revoke (US-07, US-08, US-10)
- [x] Join page for students who arrive from a link (US-09)
- [x] Notification bell, list and toasts (US-41)
- [x] Upload component with preview, progress bar, delete (US-42)
- [x] Privacy Policy and Terms of Service pages, linked in the footer (US-43)

Backend

- [x] Auth module: hashed passwords, sessions, logout
- [x] Users module: profile, avatar, contacts, online status
- [x] Organizations module: organizations, memberships, Owner/Member
- [x] Invitations module: link codes, email invitations through Redis jobs and SMTP, join, approve, revoke, expiry
- [x] Notifications module: `notify(tx, …)` used by every member (returns `send()` for after the commit); save and push live
- [x] Files module: type and size checks, storage, access control, delete
- [ ] Prisma schema co-owner (with Member 2): data model design, review every table change

### Member 2: exam builder and live exam

Frontend

- [ ] Question editor: QCM one or several answers, short answer, points, tags, difficulty, image (US-16)
- [ ] Exam settings page: type, window, duration, shuffle, pool, security level, violation rule, results visibility (US-17)
- [ ] Publish button and exam link display (US-19)
- [ ] Search with filters, sort, pages for exams and questions (US-20)
- [ ] Student dashboard with upcoming exams (US-21)
- [ ] Exam page: questions, answer inputs, saved icon, countdown, submit, reconnect banner (US-24 to US-27, US-29)
- [ ] Live monitor: student list, status, progress, action buttons; shows Member 4's alerts (US-30, US-33)

Backend

- [ ] Questions module and Exams module: CRUD, pools, shuffle per student, statuses, publishing
- [ ] Socket.IO gateway: login on the socket, one room per exam and one per teacher
- [ ] ExamSessions module: lobby, start, `answer:save` with reply, server timer, auto-submit with a Redis job
- [ ] One live connection per attempt; reconnect support
- [ ] Teacher actions: message, add time, lock, unlock, force-submit, let in
- [ ] Emit an `attempt.submitted` event that Member 3's Grading module listens to
- [ ] Prisma schema co-owner (with Member 1): data model design, review every table change

### Member 3: import, AI correction, results

Frontend

- [ ] Import page: upload, template downloads, preview table with OK / Check / Error, edit, save (US-12 to US-15)
- [ ] Short-answer review page: answer, reference, AI score, reason, confidence, accept or change (US-35)
- [ ] Similar answers page (US-36)
- [ ] Results page for students (US-39) and publish button for teachers (US-38)
- [ ] Statistics page with charts and filters, export buttons (US-40)
- [ ] Teacher help assistant: floating button and side panel, streamed answers (G14)

Backend

- [ ] Python service: `/score-short`, `/similarity`, `/ask`
- [ ] Pick and test the OpenAI models (decision G7) and keep `apps/ai/knowledge/` in line with the docs
- [ ] Import module: save the previewed questions into the bank and the exam
- [ ] AiClient module: queue in Redis, time limits, retry, clear error when AI is down
- [ ] Grading module: listen to `attempt.submitted`, correct QCM, request short-answer suggestions, store final scores, publish results
- [ ] Analytics module: statistics, PDF report, CSV export

### Member 4: platform, permissions, anti-cheating, location

Frontend

- [ ] React + Vite setup with React Router, main layout, menus per role, pages hidden by role
- [ ] Admin panel: users list, edit, delete, change role (US-11)
- [ ] Lobby system check (US-22)
- [ ] Location settings in the exam settings page: map with radius, IP range, room code switch (US-18)
- [ ] Location check in the lobby, room code input (US-23) and room code display for the projector (US-32)
- [ ] Secure Exam Mode on the exam page: fullscreen, tab and focus detection, blocked actions and shortcuts, screen and window checks, heartbeat, watermark, warnings (US-28)
- [ ] Alerts in the live monitor (US-31) and integrity report page (US-37)

Backend

- [ ] AccessControl: role and ownership check on every route and socket event
- [ ] Integrity module: save events, count violations, apply the rule (warn, lock, auto-submit), build reports
- [ ] Location module: distance check with accuracy, IP range check, rotating room code, re-check every 5 minutes
