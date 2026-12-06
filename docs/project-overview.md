# Project overview

This document gives the big picture. Detailed behaviour is in [features.md](features.md) and the
stories are in [user-stories.md](user-stories.md).

## What Evalune is

Evalune is a fully online exam platform. A teacher imports an exam from a Word (.docx) or CSV file,
publishes it, and invites students with a link. Students take the exam in their browser under
anti-cheating protection. AI helps with grading, and the teacher always makes the final decision.

### Who it is for

| Organization | Example | Type of exam |
| --- | --- | --- |
| Training company, language center | A level test sent to a client | Remote: the student takes it from anywhere |
| University, school | A mid-term exam in an exam hall | On-site: the student must be inside an area set by the teacher |

### The problem

- Creating an online exam means retyping every question into a form. Teachers already have their exams in Word files.
- Online exams are easy to cheat on: switching tabs, searching answers, taking the exam from home when it should be in the hall.
- Grading short answers takes a lot of time.

### What the platform does

1. Import: the teacher uploads a .docx or .csv file; the platform turns it into questions. The teacher checks and fixes them.
2. Publish and invite: the teacher sets the exam rules and sends an invitation link.
3. Location check: for on-site exams, the student can only start when the platform confirms they are in the right place.
4. Secure exam: fullscreen, copy and paste blocked, tab switching and other suspicious actions detected and shown live to the teacher.
5. AI grading: multiple-choice questions (QCM) are corrected automatically; short answers get an AI score suggestion.
6. Teacher review: the teacher confirms or changes every AI score, reviews cheating alerts, and publishes the results.

## Scope

### MVP (what we deliver)

- Teacher and student accounts, organizations, roles
- Exam import from .docx and .csv, with a preview and edit screen
- Manual question editor
- Exam settings: remote or on-site, time window, duration, shuffle, security level
- Invitations by link and by email list
- Location check for on-site exams (area on a map, school network, room code)
- Live exam with autosave and server timer
- Anti-cheating (Secure Exam Mode) with live alerts
- AI correction of QCM, AI assistance for short answers, teacher review
- Results, statistics, PDF and CSV export
- Notifications
- Account basics around these: email verification, password reset, ownership transfer, user and
  organization suspension by the admin, exam cancellation

### Stretch (only after every MVP story works)

These have routes and screens in the prototype, but nobody starts them before the MVP is done. The
operations are marked `x-scope: stretch` in [api/openapi.yaml](api/openapi.yaml).

- Google and 42 OAuth sign-in, and the admin settings page that toggles it
- Duplicate an exam

### Later (not in the MVP)

- Offline exams (take the exam without internet, send answers later)
- Webcam proctoring
- Full computer lockdown with Safe Exam Browser
- More languages (French, Arabic with right-to-left layout)

Anything not listed in the MVP is out of scope unless the team adds it here first.

## Users and roles

There are three account types. Teachers work inside an organization (a university, a school, a
language center). Students join exams by invitation.

| Role | Who | Can do | Cannot do |
| --- | --- | --- | --- |
| Admin | Platform administrator | Manage all users and organizations, change roles, see platform statistics | Take exams |
| Teacher | A teacher or trainer | Create an organization or join one; import and create exams; invite students; run the live monitor; review alerts; grade; publish results | See exams of other organizations or other teachers' exams, questions or grades (there is no sharing) |
| Student | A student or a client of a training center | Accept invitations, take exams, see own results, edit own profile | See other students' answers or grades; open teacher pages |

Inside an organization, a teacher is either an Owner (manages members and settings) or a Member.
Both manage only their own questions and exams: being Owner does not give access to other teachers'
content. A visitor is anyone who is not signed in. The detailed rules are in
[authorization-matrix.md](authorization-matrix.md).

## How an exam works from start to end

An exam goes through four phases: the teacher prepares it, students join, students take it under
protection, and the teacher reviews the results. Every feature belongs to one of these phases.

1. Create: the teacher uploads a .docx or .csv file, or writes questions by hand. The platform shows a preview; the teacher fixes anything wrong.
2. Configure: the teacher chooses:
   - exam type: remote or on-site
   - time window (when students can start) and duration
   - shuffle questions and answers, question pool
   - security level and what happens after violations
   - when students see their results
3. Publish and invite: the platform creates an exam link. The teacher shares it, or pastes a list of emails and the platform sends the invitations.
4. Join: the student opens the link, signs up or logs in, and the exam appears on their dashboard.
5. Lobby: 15 minutes before the start, the student runs the system check (Chrome, fullscreen, one screen). For an on-site exam, the platform also checks the location. The student accepts the rules.
6. Start: the exam opens in fullscreen. Each student gets their own order of questions.
7. During the exam: answers are saved at every change. The server runs the timer. Anti-cheating alerts go live to the teacher. For on-site exams, the location is checked again every few minutes.
8. Submit: the student submits, or the server submits automatically when time is up.
9. AI correction: QCM answers are corrected at once. Short answers get an AI score and a reason. The AI also flags answers that are too similar between students.
10. Teacher review and results: the teacher confirms or changes AI scores, checks cheating reports, and publishes the results. Students get a notification. The teacher sees statistics and exports PDF and CSV.

### Remote vs on-site exams

|  | Remote exam | On-site exam |
| --- | --- | --- |
| Example | Language center level test for a client | University mid-term in an exam hall |
| Where | Anywhere | Only inside the area set by the teacher |
| When | Any time inside the window (for example within 3 days) | At a fixed start time |
| Location check | None | Map area, school network and/or room code ([features.md](features.md#location-check-for-on-site-exams)) |
| Anti-cheating | Yes | Yes, plus location re-checks during the exam |
| Live monitor | Optional | Recommended (the teacher is in the room) |

### Exam status

| Status | Meaning |
| --- | --- |
| Draft | Being prepared; only the teacher sees it |
| Published | Link is active; invited students see it as upcoming |
| Open | Students can start (inside the time window) |
| Closed | Time window is over; all attempts are submitted |
| In review | AI correction done; the teacher is reviewing |
| Results published | Students can see their grades |
| Cancelled | The teacher cancelled the exam before it opened; invited students are notified and every link stops working |

Only a Published exam can be cancelled, and only before its window opens. A Draft is deleted instead.
Cancelled is final.

### Attempt status (one student's try)

| Status | Meaning |
| --- | --- |
| Invited | The student has the link but has not joined |
| Ready | Checks passed, waiting for the start |
| In progress | Taking the exam |
| Disconnected | Lost connection; the timer keeps running |
| Locked | Stopped by a violation rule or by the teacher; waiting for the teacher |
| Submitted | Finished; answers are final |
| Flagged | Submitted with alerts or similar answers to review |
| Graded | Teacher has confirmed the score |

## Evaluation modules and points

We need 14 points to pass. We plan 23: 14 core points plus 9 bonus points. The subject counts at
most 5 bonus points, so the best score is 19 and the 4 extra points are a safety net. A module that
does not fully work counts 0.

### Core modules (14 points, all must work)

| Category | Module | Type | Points | Lead | What we show at evaluation |
| --- | --- | --- | --- | --- | --- |
| Web | Framework for frontend and backend | Major | 2 | Member 4 | React and NestJS |
| Web | Real-time features (WebSockets) | Major | 2 | Member 2 | Live exam, autosave, live monitor, reconnect |
| User Management | Standard user management | Major | 2 | Member 1 | Profile, avatar with default, profile page, contacts with online status |
| User Management | Advanced permissions | Major | 2 | Member 4 | Admin view, edit, delete users and roles; different pages per role |
| User Management | Organization system | Major | 2 | Member 1 | Create, edit, delete organizations; add and remove members; act inside the organization |
| Modules of choice | Secure Exam Mode with location check (custom) | Major | 2 | Member 4 | All anti-cheating protections, the location check, live alerts, integrity report |
| Web | ORM | Minor | 1 | Members 1 and 2 | Prisma schema and migrations |
| Web | Notification system | Minor | 1 | Member 1 | A notification for every create, update and delete that concerns another user, live (toast and bell) and in the notification center (decision N9) |
|  | Total |  | 14 |  |  |

### Bonus modules (9 planned, 5 counted)

| Category | Module | Type | Points | Lead | What we show at evaluation |
| --- | --- | --- | --- | --- | --- |
| AI | LLM system interface | Major | 2 | Member 3 | AI suggests short-answer scores; the AI reason is streamed to the teacher; errors handled; rate limit per user. The teacher help assistant (G14) shows the same: answers streamed word by word, errors handled, 5 questions per teacher per minute |
| AI | RAG system (proposed, see below) | Major | 2 | Member 3 | The teacher help assistant (G14): a teacher asks how to use Evalune; the AI service retrieves the best help passages (embeddings + TF-IDF, top 3 above a minimum score) and answers only from them, or says the help does not cover it |
| Data and Analytics | Advanced analytics dashboard | Major | 2 | Member 3 | Charts, live updates, PDF and CSV export, date and group filters |
| Data and Analytics | Data export and import | Minor | 1 | Member 3 | Import .csv / .docx with validation and bulk save; export results as CSV, JSON and XML |
| Web | File upload and management | Minor | 1 | Member 1 | Images, PDF, .docx, .csv; checks on both sides; preview; progress; delete |
| Web | Advanced search | Minor | 1 | Member 2 | Filters, sorting, pages on exams and questions |
|  | Total |  | 9 |  |  |

**RAG module: open questions (added 2026-12-06, not yet agreed by the team).**
- **One feature, two majors?** The help assistant is the demo for RAG and also a second demo for the LLM
  interface. Ask the team, and check the subject, whether one feature may count for both. If not, the LLM
  module keeps the short-answer suggestions as its demo and RAG keeps the assistant.
- **"Large dataset" is not met yet.** `apps/ai/knowledge/` holds about 1,400 words (2 files). The subject asks
  for a large dataset. Before claiming the module, grow it (for example from the platform descriptions in
  `docs/`, about 51,000 words, without developer-only material), split it at section boundaries, and prepare
  test questions with the passages they should find.

If we run late, we drop Advanced search first, then Data export and import. We never drop a core module.

### Why the custom module is a Major

- Why we chose it: without anti-cheating and location control, online exam results cannot be trusted. It is the core value of the product.
- Technical challenges: browser APIs (Fullscreen, Page Visibility, Geolocation, screen detection), distance and accuracy checks on the server, a rotating room code, live event streams per student, violation rules, and reconnection without losing state.
- Value: remote exams stay fair, and on-site exams can only be taken in the hall.
- Why it is a Major: it touches frontend, backend, database, WebSockets and the AI similarity check, and is as large as the Major modules in the subject.

### Requirements that are easy to miss

- Contacts with online status are required by the user management module. Without them, the module counts 0.
- Notifications are sent for every create, update and delete that concerns another user, not only for exam events (organizations, invitations, contacts, admin changes). The person who acted sees a toast (decision N9).
- The LLM module requires streaming: the AI reason must appear word by word.
- The justification of the custom module must be in the project README.
