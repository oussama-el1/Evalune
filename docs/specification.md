<!-- Exported from the live spec: https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994. The live doc is the source of truth. -->

# Evalune — Project Specification & MVP Architecture

## 1. Overview

Evalune is a 100% online exam platform. A teacher imports an exam from a Word (.docx) or CSV file, publishes it, and invites students with a link. Students take the exam in their browser under anti-cheating protection, AI helps with grading, and the teacher always has the final word.

### Who it is for

| Organization | Example | Type of exam |
| --- | --- | --- |
| training company, Language center | A level test sent to a client | **Remote**: the student takes it from anywhere |
| University, school | A mid-term exam in an exam hall | **On-site**: the student must be inside an area set by the teacher |

### The problem

- Creating an online exam means retyping every question into a form. Teachers already have their exams in Word files.
- Online exams are easy to cheat on: switching tabs, searching answers, taking the exam from home when it should be in the hall.
- Grading short answers takes a lot of time.

### What the platform does

1. **Import:** the teacher uploads a .docx or .csv file; the platform turns it into questions. The teacher checks and fixes them.
2. **Publish and invite:** the teacher sets the exam rules and sends an invitation link.
3. **Location check:** for on-site exams, the student can only start when the platform confirms they are in the right place.
4. **Secure exam:** fullscreen, copy and paste blocked, tab switching and other suspicious actions detected and shown live to the teacher.
5. **AI grading:** multiple-choice questions (QCM) are corrected automatically; short answers get an AI score suggestion.
6. **Teacher review:** the teacher confirms or changes every AI score, reviews cheating alerts, and publishes the results.

### MVP scope (what we deliver)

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

### Later (not in the MVP)

- Offline exams (take the exam without internet, send answers later)
- Webcam proctoring
- Full computer lockdown with Safe Exam Browser
- More languages (French, Arabic with right-to-left layout)

## 2. Users and roles

There are three account types. Teachers work inside an **organization** (a university, a school, a language center); students join exams by invitation.

| Role | Who | Can do | Cannot do |
| --- | --- | --- | --- |
| Admin | Platform administrator | Manage all users and organizations, change roles, see platform statistics | Take exams |
| Teacher | A teacher or trainer | Create an organization or join one; import and create exams; invite students; run the live monitor; review alerts; grade; publish results | See exams of other organizations or other teachers' exams unless shared |
| Student | A student or a client of a training center | Accept invitations, take exams, see own results, edit own profile | See other students' answers or grades; open teacher pages |

Inside an organization, a teacher is either **Owner** (manages members and settings) or **Member** (manages only their own exams).

## 3. How an exam works from start to end

An exam goes through four phases: the teacher prepares it, students join, students take it under protection, and the teacher reviews the results. Every feature in this document belongs to one of these steps.

> Figure 1 · exam journey in four phases: see the [live spec](https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994).

### Step by step

1. **Create.** The teacher uploads a .docx or .csv file, or writes questions by hand. The platform shows a preview; the teacher fixes anything wrong.
2. **Configure.** The teacher chooses:
   - exam type: **Remote** or **On-site**
   - time window (when students can start) and duration
   - shuffle questions and answers, question pool
   - security level and what happens after violations
   - when students see their results
3. **Publish and invite.** The platform creates an exam link. The teacher shares it, or pastes a list of emails and the platform sends the invitations.
4. **Join.** The student opens the link, signs up or logs in, and the exam appears on their dashboard.
5. **Lobby.** 15 minutes before the start, the student runs the system check (Chrome, fullscreen, one screen). For an on-site exam, the platform also checks the location. The student accepts the rules.
6. **Start.** The exam opens in fullscreen. Each student gets their own order of questions.
7. **During the exam.** Answers are saved at every change. The server runs the timer. Anti-cheating alerts go live to the teacher. For on-site exams, the location is checked again every few minutes.
8. **Submit.** The student submits, or the server submits automatically when time is up.
9. **AI correction.** QCM answers are corrected at once. Short answers get an AI score and a reason. The AI also flags answers that are too similar between students.
10. **Teacher review and results.** The teacher confirms or changes AI scores, checks cheating reports, and publishes the results. Students get a notification. The teacher sees statistics and exports PDF and CSV.

### Remote vs on-site exams

|  | Remote exam | On-site exam |
| --- | --- | --- |
| Example | Language center level test for a client | University mid-term in an exam hall |
| Where | Anywhere | Only inside the area set by the teacher |
| When | Any time inside the window (for example within 3 days) | At a fixed start time |
| Location check | None | Map area, school network, and/or room code (section 4.4) |
| Anti-cheating | Yes | Yes, plus location re-checks during the exam |
| Live monitor | Optional | Recommended (the teacher is in the room) |

### Status of an exam

| Status | Meaning |
| --- | --- |
| Draft | Being prepared; only the teacher sees it |
| Published | Link is active; invited students see it as upcoming |
| Open | Students can start (inside the time window) |
| Closed | Time window is over; all attempts are submitted |
| In review | AI correction done; the teacher is reviewing |
| Results published | Students can see their grades |

### Status of a student's attempt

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

### What if something goes wrong?

| Situation | What the platform does |
| --- | --- |
| The file cannot be read or some questions are unclear | The preview marks those questions in red; the teacher fixes or deletes them before publishing |
| The student's internet drops for a moment | The page shows "reconnecting" and keeps unsent answers in memory, then sends them. The event is logged. |
| The student refreshes or reopens the browser | They return to where they were. The timer did not stop. The event is logged. |
| The student opens the exam on a second tab or device | The second one is refused and the attempt gets an alert |
| On-site: the location check fails | The student cannot start; they see why. The teacher can let them in manually from the monitor. |
| On-site: the student leaves the area during the exam | The server locks the attempt and alerts the teacher, who unlocks or force-submits it |
| The AI service is down | QCM with a confirmed answer key are still corrected. AI suggestions wait in a queue and run when the service is back. |

## 4. Feature specifications

This section says exactly how each feature must behave. The owner of each feature is in section 7.

### 4.1 Exam import from .docx and .csv

Teachers can upload a file instead of typing every question. The platform reads it, shows a preview, and saves nothing until the teacher confirms.

**How the import works**

1. The teacher uploads a .docx or .csv file (max 10 MB). The platform offers a template for each format.
2. The backend sends the file to the Python service, which reads it.
   - **CSV:** read row by row with the columns below.
   - **DOCX that follows the template:** read with simple rules (numbered question, lettered options, answer line).
   - **DOCX in another layout:** the AI extracts the questions, options and answers.
3. The teacher sees a preview table. Each question is marked **OK**, **Check** (something is missing, for example no correct answer) or **Error** (could not be read).
4. The teacher edits, deletes or adds questions, then saves them into the exam.

**CSV columns**

| Column | Required | Example |
| --- | --- | --- |
| `type` | Yes | `qcm_single`, `qcm_multiple`, `short` |
| `question` | Yes | What is the capital of Morocco? |
| `option_a` to `option_f` | For QCM | Rabat |
| `correct` | For QCM | `A` or `A;C` |
| `reference_answer` | For short | The key idea the answer must contain |
| `points` | No (default 1) | 2 |
| `tags` | No | geography;capitals |
| `difficulty` | No | easy, medium, hard |

**DOCX template**

```text
1. What is the capital of Morocco? [2 points]
A) Casablanca
B) Rabat
C) Marrakech
Answer: B

2. Explain why the sky is blue. [4 points]
Type: short
Reference: Sunlight is scattered by air molecules; blue light is scattered the most.
```

### 4.2 Question types

| Type | Student does | How it is corrected |
| --- | --- | --- |
| QCM, one answer | Picks one option | Automatically, with the confirmed answer key |
| QCM, several answers | Picks all correct options | Automatically; full points only if all correct options are picked and no wrong one (partial credit can be turned on) |
| Short answer | Types a few sentences | AI suggests a score and a reason; the teacher decides |

### 4.3 Invitations and exam links

- Each published exam gets a link: `https://<our-domain>/exam/<code>`.
- **Invite-only** (default): the teacher pastes a list of emails. Only those people can join. They receive an email with the link.
- **Open link:** anyone with the link can join after signing up. The teacher can require approval before the student can start.
- A student without an account signs up from the link; the email is pre-filled.
- The teacher can see who opened the link, who joined, and who started. They can resend, revoke an invitation, or disable the link.
- A link stops working after the exam window closes.

### 4.4 Location check for on-site exams

For on-site exams, the student must prove they are in the right place before starting and during the exam. The teacher picks one or more methods; we recommend **map area + room code**.

| Method | How the teacher sets it | How it is checked | Limits |
| --- | --- | --- | --- |
| Map area | Pins the exam hall on a map (or clicks "use my location") and sets a radius (50 to 500 m) | The student's browser shares its location (with permission). The server checks the distance and the accuracy. | Location on laptops can be approximate; location can be faked by a technical student |
| School network | Enters the school's public IP address or range | The server checks the student's IP address | Does not work if students use mobile data |
| Room code | Shows a 6-digit code on the projector from the live monitor; it changes every 60 seconds | The student types the current code in the lobby | The code could be shared by phone for up to 60 seconds |

Rules:

- If the check fails, the student sees why ("You are 1.2 km from the exam hall") and cannot start.
- During the exam, the server re-checks the location every 5 minutes. If the student is outside the area, the attempt is locked until the teacher unlocks or force-submits it, with an `OUT_OF_AREA` alert.
- The teacher can always let a student in manually from the live monitor, and this is logged.
- We store only the result of the check and the distance, not the student's exact position.

### 4.5 Live exam

- **Autosave:** each answer is sent over WebSocket as soon as it changes. The server saves it and replies "saved"; the student sees a saved icon.
- **Server timer:** start and end times live on the server. Changing the computer clock does nothing. When time is up, the server submits the attempt by itself.
- **Reconnect:** if the connection drops, the page keeps unsent answers and sends them again when it reconnects. The server keeps the newest version of each answer.
- **One session:** only one live connection per attempt. A second tab or device is refused.
- **Live monitor (teacher):** every student's status, number of answered questions, time left, and alerts, updated live.
- **Teacher actions:** message one student or all, add time, lock or unlock a student, force-submit, let a student in manually (on-site), end the exam for everyone.

### 4.6 Anti-cheating (Secure Exam Mode)

A web page cannot lock the whole computer. So we **block what the browser allows and detect and report the rest**. An alert is never a proof: the teacher always decides.

| Protection | What happens |
| --- | --- |
| Fullscreen required | Leaving fullscreen hides the questions until the student returns; alert `FULLSCREEN_EXIT` |
| Tab or window switch | Detected with the time away; alert `TAB_HIDDEN` or `WINDOW_BLUR` |
| Copy, paste, cut, right-click, text selection, print | Blocked on the exam page; attempts logged (`COPY_ATTEMPT`, `PASTE_ATTEMPT`...) |
| Common shortcuts (Ctrl+C, Ctrl+V, Ctrl+P, F12...) | Blocked when the browser allows it; logged `SHORTCUT_BLOCKED` |
| Second screen | Checked in the lobby (cannot start) and during the exam; alert `SECOND_SCREEN` |
| Very small window (split screen) | Alert `WINDOW_TOO_SMALL` |
| Second tab or device | Refused; alert `SECOND_SESSION` |
| Heartbeat every 10 seconds | Missing heartbeats mark the student Disconnected; `DISCONNECTED` / `RECONNECTED` logged |
| Different exam per student | Question pool and shuffled order |
| Watermark | Student name and ID shown faintly over the questions |
| Location (on-site) | Re-checked by the server every 5 minutes; leaving the area locks the attempt; alert `OUT_OF_AREA` |
| Similar answers | After the exam, AI compares short answers between students; flag `SIMILAR_ANSWERS` |

**Security levels** (chosen per exam):

| Level | Fullscreen | One screen | Default rule |
| --- | --- | --- | --- |
| Standard | Asked | Checked | Warn only |
| Strict | Required | Required | Lock after 3 violations |
| Maximum | Required | Required | Lock at the first violation |

**Violation rule** (chosen per exam): warn only, lock after N violations (the teacher unlocks or force-submits), or auto-submit after N violations (attempt marked Flagged).

**Integrity report:** after the exam, each student has a timeline of every event, the location checks, and any similar-answer matches. The teacher chooses: accept, apply a penalty, or cancel the attempt, with a comment.

**Privacy:** we record events on the exam page only. No camera, no microphone, no screen recording, no exact position stored.

### 4.7 AI correction

AI runs on our own server (Python service). No exam content is sent to an outside AI company.

**QCM**

1. The answer key comes from the imported file or from the teacher.
2. At grading time, answers are compared with the confirmed key. This is instant and gives the same result every time.
3. The AI also flags questions where many students chose the same wrong answer, which can mean a mistake in the key.

**Short answers**

1. The teacher gives a reference answer (and optional grading notes) for each question.
2. After submission, the AI compares each answer with the reference and returns a suggested score, a one-line reason, and a confidence level.
3. Low-confidence suggestions are highlighted so the teacher checks them first.
4. The teacher accepts or changes every score. Nothing is published before the teacher confirms. **The teacher has the final word.**

### 4.8 Results and statistics

- The teacher publishes results when ready; students get a notification and see their score per question (and corrections if the teacher allows it).
- Statistics per exam: average, score distribution, success rate per question, time spent, number of alerts. Filters by date, group and exam.
- Export: PDF report and CSV grade sheet.

### 4.9 Notifications

Every create, update and delete that concerns a user sends a notification: a toast on screen and an entry in the notification center. Examples: invitation received, exam opens in 15 minutes, exam submitted, results published, alert on a student (teacher), member added to an organization.

## 5. User stories

Each story becomes one or more tickets. The owner builds both the page and the backend for it. "Done when" is what the reviewer checks before merging.

### Accounts, organizations, invitations

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-01 | Visitor | Sign up with email and password | Password stored hashed; invalid fields refused in the form and by the API | Member 1 |
| US-02 | User | Log in and log out | Session created and removed; protected pages redirect to login | Member 1 |
| US-03 | User | Edit my profile and upload an avatar | Changes saved; default avatar when none | Member 1 |
| US-04 | User | Add or remove contacts and see who is online | List updates live when someone connects or disconnects | Member 1 |
| US-05 | Teacher | Create an organization and invite other teachers | Invited teachers join as Members; I am Owner | Member 1 |
| US-06 | Owner | Remove a member or change their role in my organization | Removed member loses access at once | Member 1 |
| US-07 | Teacher | Invite students by pasting a list of emails | Each email receives an invitation with the exam link | Member 1 |
| US-08 | Teacher | Share an open link, with optional approval | Anyone with the link can join; if approval is on, I approve before they can start | Member 1 |
| US-09 | Student | Join an exam from a link, signing up if needed | Exam appears on my dashboard; email pre-filled on sign-up | Member 1 |
| US-10 | Teacher | See who opened, joined and started; resend or revoke | Invitation list shows each status; revoked links stop working | Member 1 |
| US-11 | Admin | View, edit and delete users and change roles | Changes apply on the user's next page load | Member 4 |

### Creating exams

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-12 | Teacher | Import an exam from a .csv file | Questions appear in a preview table with OK / Check / Error | Member 3 |
| US-13 | Teacher | Import an exam from a .docx file | Template files are read by rules; other layouts are read by AI | Member 3 |
| US-14 | Teacher | Download the .csv and .docx templates | Both files download from the import page | Member 3 |
| US-15 | Teacher | Fix, delete or add questions in the preview | Changes are saved only when I click Save | Member 3 |
| US-16 | Teacher | Write or edit questions by hand | QCM (one or several answers) and short answer, with points, tags, difficulty, image | Member 2 |
| US-17 | Teacher | Set exam type, time window, duration, shuffle, pool, security level, violation rule, results visibility | All settings are saved and applied during the exam | Member 2 |
| US-18 | Teacher | Set the location check for an on-site exam | Map area with radius, school network, and/or room code | Member 4 |
| US-19 | Teacher | Publish the exam and get its link | Link is active; invited students are notified | Member 2 |
| US-20 | Teacher | Search my exams and questions | Filters, sorting and pages | Member 2 |

### Taking the exam

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-21 | Student | See my upcoming exams | Dashboard shows date, window, duration and type | Member 2 |
| US-22 | Student | Run the system check in the lobby | Each check shows pass or fail with a clear fix | Member 4 |
| US-23 | Student | Pass the location check for an on-site exam | I start only when the check passes; I see why it fails | Member 4 |
| US-24 | Student | Start the exam in fullscreen | Questions appear only in fullscreen, in my own order | Member 2 |
| US-25 | Student | Have my answers saved automatically | Saved icon after the server confirms | Member 2 |
| US-26 | Student | See the time left | Countdown matches the server | Member 2 |
| US-27 | Student | Continue after a disconnection or refresh | Answers are there; I continue where I was | Member 2 |
| US-28 | Student | Be warned when I break a rule | Message says what happened and how many warnings are left | Member 4 |
| US-29 | Student | Submit my exam | Confirmation shown; answers are final | Member 2 |

### During the exam (teacher)

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-30 | Teacher | See each student's status and progress live | Status and answered count update within seconds | Member 2 |
| US-31 | Teacher | Get anti-cheating alerts live | Each alert shows student, type and time | Member 4 |
| US-32 | Teacher | Show the room code on the projector | Big 6-digit code that changes every 60 seconds | Member 4 |
| US-33 | Teacher | Message, add time, lock, unlock, force-submit, or let a student in | Action reaches the student at once and is logged | Member 2 |

### Correction and results

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-34 | Teacher | Get QCM corrected automatically | Scores exist as soon as the student submits | Member 3 |
| US-35 | Teacher | Review short answers with AI suggestions | I see answer, reference, AI score, reason, confidence; I accept or change | Member 3 |
| US-36 | Teacher | See answers that are too similar between students | Pairs listed side by side | Member 3 |
| US-37 | Teacher | Read a student's integrity report and decide | Timeline of events; accept, penalty or cancel with a comment | Member 4 |
| US-38 | Teacher | Publish results | Students are notified; nothing visible before | Member 3 |
| US-39 | Student | See my score and corrections | Score per question after publication | Member 3 |
| US-40 | Teacher | See statistics and export PDF / CSV | Charts with filters; files download correctly | Member 3 |

### Across the platform

| ID | As a... | I want to... | Done when | Owner |
| --- | --- | --- | --- | --- |
| US-41 | User | Get a notification for every create, update or delete that concerns me | Toast plus notification center entry | Member 1 |
| US-42 | User | Upload and delete files (avatar, question images, import files) | Type and size checked on both sides; preview; progress bar | Member 1 |
| US-43 | Visitor | Read the Privacy Policy and Terms of Service | Linked in the footer of every page, real content | Member 1 |

## 6. Architecture

The platform runs on our server as 6 Docker containers started with `docker compose up --build`. Browsers talk only to Nginx over HTTPS; everything else stays inside the server. Figure 2 shows all parts and what goes between them.

> Figure 2. Evalune: 100% online, everything runs on our server: see the [live spec](https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994).

*Figure 2 · System architecture: browsers, internet, and the 6 containers on our server, with the owner of each backend part.*

### The 6 containers

| Container | Technology | What it does |
| --- | --- | --- |
| proxy | Nginx | The only door in. HTTPS, rate limits; serves the React app (built static files) and sends `/api` + `/socket.io` to NestJS |
| api | NestJS, Socket.IO, Prisma | All business logic and the live exam |
| db | PostgreSQL | All data |
| cache | Redis | Job queue (auto-submit, AI jobs, emails), rate limits, live state of connected students |
| ai | Python, FastAPI | File reading (.docx, .csv), short-answer scoring, similarity check |
| mail | Mailpit (development and evaluation) | Catches invitation emails so we can test them without a real mail server; replaced by a real SMTP service in production |

Uploaded files, database data and AI model files are kept in Docker volumes.

### How the parts talk

| From | To | How | Used for |
| --- | --- | --- | --- |
| Browser | Nginx | HTTPS and WSS | Everything users do |
| Nginx | NestJS | HTTP and WebSocket | API and live events (Nginx serves the pages itself) |
| NestJS | PostgreSQL | Prisma | Reading and saving data |
| NestJS | Redis | Redis protocol | Jobs, timers, rate limits, live state |
| NestJS | Python AI | REST (results come back as jobs finish) | Import, AI suggestions, similarity |
| NestJS | Mail | SMTP | Invitation and notification emails |

### Backend modules (NestJS) and owners

One NestJS app split into modules. Each module owns its tables and routes. The owner builds the module and its pages.

| Module | Job | Owner |
| --- | --- | --- |
| Auth | Sign up, log in, sessions, password hashing | Member 1 |
| Users | Profiles, avatars, contacts, online status | Member 1 |
| Organizations | Organizations, members, Owner/Member roles | Member 1 |
| Invitations | Exam links, email invitations, join flow, approvals | Member 1 |
| Notifications | Save and push notifications | Member 1 |
| Files | Upload, check, store, preview, delete | Member 1 |
| Questions | Question bank, manual editor, tags, search | Member 2 |
| Exams | Settings, pools, shuffle, publishing, statuses | Member 2 |
| ExamSessions | Lobby, live delivery, autosave, server timer, auto-submit, teacher actions, live monitor | Member 2 |
| Import | Upload, send to the AI service, preview, save | Member 3 |
| Grading | QCM correction, short-answer review, results publication | Member 3 |
| Analytics | Statistics, PDF and CSV export | Member 3 |
| AiClient | Calls to the Python service, queue, time limits | Member 3 |
| AccessControl | Role and ownership checks on every route and socket event; admin panel | Member 4 |
| Integrity | Anti-cheating events, violation rules, integrity reports | Member 4 |
| Location | Map area, school network and room code checks | Member 4 |

### Python AI service routes

| Route | Input | Output | Owner |
| --- | --- | --- | --- |
| `POST /parse` | .docx or .csv file | List of questions with status OK / Check / Error | Member 3 |
| `POST /score-short` | Question, reference, student answer | Suggested score, reason, confidence | Member 3 |
| `POST /similarity` | All short answers of one question | Pairs of students with a similarity score | Member 3 |

The service uses an open-source language model and a text-similarity model that run on our server. Member 3 picks and tests them first, before building the AI features.

### Live exam events (Socket.IO)

Fixed names so frontend and backend match.

| Event | Direction | Carries | Owner |
| --- | --- | --- | --- |
| `exam:join` | Student to server | Enter the lobby or reconnect | Member 2 |
| `exam:started` | Server to student | Questions in this student's order, end time | Member 2 |
| `answer:save` | Student to server | One answer; server replies "saved" | Member 2 |
| `attempt:submit` | Student to server | Final submit | Member 2 |
| `heartbeat` | Student to server | "Still here", every 10 s | Member 4 |
| `integrity:event` | Student to server | One anti-cheating event | Member 4 |
| `location:check` | Student to server | Location or room code result | Member 4 |
| `monitor:update` | Server to teacher | Status, progress, alerts of one student | Member 2 |
| `teacher:action` | Teacher to server | Message, add time, lock, unlock, submit, let in | Member 2 |
| `attempt:locked`, `attempt:unlocked`, `time:changed` | Server to student | Result of an action or a violation rule | Member 2 |
| `notification:new` | Server to any user | New notification | Member 1 |
| `presence:update` | Server to users | A contact went online or offline | Member 1 |

### Main data tables

The full schema goes in the README. Each member adds their own tables through a reviewed PR.

| Table | Holds | Linked to |
| --- | --- | --- |
| User | Email, password hash, name, avatar, role | Membership, Contact, Attempt |
| Organization | Name, settings | Membership, Exam |
| Membership | A teacher in an organization (Owner or Member) | User, Organization |
| Contact | Two users who added each other | User |
| Question | Type, text, options, key or reference, points, tags, difficulty | Exam, File |
| Exam | Title, type (remote / on-site), window, duration, pool, shuffle, security level, rule, status | Organization, Question, LocationRule |
| LocationRule | Map center and radius, allowed IP range, room code on/off | Exam |
| Invitation | Email or open link, status, approved or not | Exam, User |
| ImportJob | Uploaded file, status, parsed questions | Exam, File |
| Attempt | One student's try: status, start, submit, score, decision | Exam, User |
| AttemptQuestion | Questions and order this student got | Attempt, Question |
| Answer | Answer, score, AI suggestion, final score | Attempt, Question |
| IntegrityEvent | Event name, severity, time, details | Attempt |
| LocationCheck | Method, passed or not, distance, time | Attempt |
| Notification | Message, read or not | User |
| File | Name, type, size, owner, path | User |

## 7. Team: who builds what

Work is split by feature, not by layer. Each member owns complete features: the pages (React) **and** the backend (NestJS module, database tables, tests). Figure 3 shows the split.

> Figure 3 · who builds what: see the [live spec](https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994).

### Team roles

| Member | Team role | Responsibilities | Owns |
| --- | --- | --- | --- |
| Member 1 | Product Owner + developer | Keeps the backlog, sets priorities, accepts finished features, speaks for the team at evaluation | Accounts, organizations, invitations, notifications, files |
| Member 2 | Project Manager / Scrum Master + developer | Runs meetings, keeps the board and deadlines, removes blockers | Exam builder, publishing, live exam, live monitor, search |
| Member 3 | AI/ML Lead + developer | Chooses and tests AI models, owns the Python service | File import, AI correction, results, statistics, exports |
| Member 4 | Tech Lead + developer | Sets up the project, decides technical rules, reviews risky PRs | Infrastructure, permissions, anti-cheating, location check |

### Member 1: accounts, organizations, invitations

Frontend

- [ ] Sign-up, login, logout pages (US-01, US-02)
- [ ] Profile page with edit form and avatar upload (US-03)
- [ ] Contacts list with add, remove and online dot (US-04)
- [ ] Organization pages: create, members list, invite teachers, change role, remove (US-05, US-06)
- [ ] Invitation page of an exam: paste emails, copy open link, approval list, status per student, resend, revoke (US-07, US-08, US-10)
- [ ] Join page for students coming from a link (US-09)
- [ ] Notification bell, list and toasts (US-41)
- [ ] Upload component with preview, progress bar, delete (US-42)
- [ ] Privacy Policy and Terms of Service pages, linked in the footer (US-43)

Backend

- [ ] Auth module: hashed passwords, sessions, logout
- [ ] Users module: profile, avatar, contacts, online status
- [ ] Organizations module: organizations, memberships, Owner/Member
- [ ] Invitations module: link codes, email invitations through Redis jobs and SMTP, join, approve, revoke, expiry
- [ ] Notifications module: `notify(user, message)` used by every member; save and push live
- [ ] Files module: type and size checks, storage, access control, delete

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

### Member 3: import, AI correction, results

Frontend

- [ ] Import page: upload, template downloads, preview table with OK / Check / Error, edit, save (US-12 to US-15)
- [ ] Short-answer review page: answer, reference, AI score, reason, confidence, accept or change (US-35)
- [ ] Similar answers page (US-36)
- [ ] Results page for students (US-39) and publish button for teachers (US-38)
- [ ] Statistics page with charts and filters, export buttons (US-40)

Backend

- [ ] Python service: `/parse`, `/score-short`, `/similarity`
- [ ] Pick and test the language model and the similarity model on our server
- [ ] Import module: file upload, call to the AI service, preview storage, save into questions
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
- [ ] Secure Exam Mode on the exam page: fullscreen, tab/focus detection, blocked actions and shortcuts, screen and window checks, heartbeat, watermark, warnings (US-28)
- [ ] Alerts in the live monitor (US-31) and integrity report page (US-37)

Backend

- [ ] Repo setup, lint, format, commit rules, `.env.example`
- [ ] Docker Compose with the 6 containers and volumes; Nginx with HTTPS
- [ ] Prisma schema owner: reviews every table change
- [ ] AccessControl: role and ownership check on every route and socket event
- [ ] Integrity module: save events, count violations, apply the rule (warn, lock, auto-submit), build reports
- [ ] Location module: distance check with accuracy, IP range check, rotating room code, re-check every 5 minutes

## 8. Modules and points

We need 14 points to pass. We plan 21: 14 core points plus 7 bonus points. The subject counts at most 5 bonus points, so the best score is 19; the 2 extra points are a safety net. A module that does not fully work counts 0.

### Core modules (14 points, all must work)

| Category | Module | Type | Points | Lead | What we show at evaluation |
| --- | --- | --- | --- | --- | --- |
| Web | Framework for frontend and backend | Major | 2 | Member 4 | React and NestJS |
| Web | Real-time features (WebSockets) | Major | 2 | Member 2 | Live exam, autosave, live monitor, reconnect |
| User Management | Standard user management | Major | 2 | Member 1 | Profile, avatar with default, profile page, **contacts with online status** |
| User Management | Advanced permissions | Major | 2 | Member 4 | Admin view, edit, delete users and roles; different pages per role |
| User Management | Organization system | Major | 2 | Member 1 | Create, edit, delete organizations; add and remove members; act inside the organization |
| Modules of choice | **Secure Exam Mode with location check** (custom) | Major | 2 | Member 4 | All protections of section 4.6, location check of section 4.4, live alerts, integrity report |
| Web | ORM | Minor | 1 | Member 4 | Prisma schema and migrations |
| Web | Notification system | Minor | 1 | Member 1 | A notification for **every** create, update and delete |
|  |  |  | **14** |  |  |

### Bonus modules (7 planned, 5 counted)

| Category | Module | Type | Points | Lead | What we show at evaluation |
| --- | --- | --- | --- | --- | --- |
| AI | LLM system interface | Major | 2 | Member 3 | AI reads .docx files, suggests short-answer scores; the AI reason is **streamed** to the teacher; errors handled; rate limit per user |
| Data and Analytics | Advanced analytics dashboard | Major | 2 | Member 3 | Charts, live updates, PDF and CSV export, date and group filters |
| Data and Analytics | Data export and import | Minor | 1 | Member 3 | Import .csv / .docx with validation and bulk save; export results as CSV, JSON and XML |
| Web | File upload and management | Minor | 1 | Member 1 | Images, PDF, .docx, .csv; checks on both sides; preview; progress; delete |
| Web | Advanced search | Minor | 1 | Member 2 | Filters, sorting, pages on exams and questions |
|  |  |  | **7** |  |  |

### Why the custom module is a Major

- **Why we chose it:** without anti-cheating and location control, online exam results cannot be trusted. It is the core value of the product.
- **Technical challenges:** browser APIs (Fullscreen, Page Visibility, Geolocation, screen detection), distance and accuracy checks on the server, a rotating room code, live event streams per student, violation rules, and reconnection without losing state.
- **Value:** remote exams stay fair, and on-site exams can only be taken in the hall.
- **Why Major:** it touches frontend, backend, database, WebSockets and the AI similarity check, and is as large as the Major modules in the subject.

### Easy to miss

- **Contacts with online status** are required by the user management module. Without them, the module counts 0.
- **Notifications for every create, update and delete**, not only exam events.
- **Streaming** is required by the LLM module: the AI reason must appear word by word.
- **Custom module justification** must be in the README.

If we run late, we drop Advanced search first, then Data export and import. We never drop a core module.
