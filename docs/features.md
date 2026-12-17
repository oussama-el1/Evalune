# Feature specifications

How each feature must behave. Owners are listed in [ownership.md](ownership.md) and stories in
[user-stories.md](user-stories.md). If a behaviour is not described here or in a story, do not
invent it. Raise it with the Product Owner (Member 1) and add it here first.

## Exam import from .docx and .csv

Stories: US-12 to US-15. Owner: Member 3.

Teachers can upload a file instead of typing every question. The platform reads it, shows a preview,
and saves nothing until the teacher confirms.

1. On the exam wizard's "Add questions" step, the teacher picks "Import DOCX" or "Import CSV" and uploads a
   .docx or .csv file (max 10 MB, at most 200 questions). Both templates download from the same page.
2. The browser reads the file with the rules below (decision IM1); nothing is sent to the server yet.
   - CSV: read row by row with the columns below.
   - DOCX that follows the template: read with simple rules (numbered question, lettered options, answer line).
   - DOCX in another layout: not read. When no numbered question is found, the file is refused with a link to
     the template (decision IM5). There is no AI reading of files.
3. The teacher sees the preview. Each question is marked (decision IM2):
   - **OK**: ready to save.
   - **Check**: it can be saved, but the reader filled something in or found something odd: no points in a
     DOCX question (counted as 1), two options with the same text, the same question twice, a numbering jump,
     a reference answer on a choice question (left out).
   - **Error**: it cannot be saved yet: a line or value that could not be read, no correct answer, an answer
     letter that is not an option, a short answer without a reference answer, and every other rule of manual
     creation. Each row says why.
4. The teacher edits (same form as the question editor), deletes or adds questions. The preview stays in the
   browser tab until it is saved, so leaving the step loses nothing.
5. Save is possible when no row is an Error. It creates the questions in the teacher's question bank and adds
   them after the exam's last question, all at once or not at all (`POST /exams/{examId}/import-questions`).

### CSV columns

The first line names the columns, in any order and in any letter case. Only `type` and `question` are
required; an unknown column refuses the file.

| Column | Required | Example |
| --- | --- | --- |
| `type` | Yes | `qcm_single`, `qcm_multiple`, `short` |
| `question` | Yes | What is the capital of Morocco? |
| `option_a` to `option_f` | For QCM | Rabat |
| `correct` | For QCM | `A` or `A;C` |
| `reference_answer` | For short | The key idea the answer must contain |
| `points` | No (default 1) | 2 |
| `tags` | No | geography;capitals |
| `difficulty` | No (default medium) | easy, medium, hard |

A multiple-choice question may have one correct answer, as in the question editor. Partial credit and grading
notes are set in the preview.

### DOCX template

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

Type the question numbers yourself: Word's automatic list numbering is not read. A line under a question that
is not an option or a field continues the question text (or the reference answer); after the options it is an
Error for that question only. Lines before question 1 (a title, instructions) are skipped. Optional lines
(decision IM3): `Type:` (without it, options make a choice question and several answer letters make it
multiple choice), `Difficulty:` and `Tags:` (separated by `;`). `Answer: A;C` marks several answers. Shift+Enter
line breaks count as new lines.

## Question types

Stories: US-16, US-34, US-35.

| Type | Student does | How it is corrected |
| --- | --- | --- |
| QCM, one answer (`qcm_single`) | Picks one option | Automatically, with the confirmed answer key |
| QCM, several answers (`qcm_multiple`) | Picks all correct options | Automatically; full points only if all correct options are picked and no wrong one (partial credit can be turned on) |
| Short answer (`short`) | Types a few sentences | AI suggests a score and a reason; the teacher decides |

Each question has points, tags, difficulty and an optional image (US-16).

## Invitations and exam links

Stories: US-07 to US-10. Owner: Member 1.

- Each published exam gets a link: `https://<our-domain>/exam/<code>`.
- Invite-only (default): the teacher pastes a list of emails. Only those people can join. They receive an email with the link.
- Open link: anyone with the link can join after signing up. The teacher can require approval before the student can start.
- A student without an account signs up from the link; the email is pre-filled.
- A user must verify their email before joining an exam or accepting an organization invitation.
  Invite-only exams trust the email address, so it has to be proven. Signing in with a password also
  needs a verified email: the link in the verification email signs the user in (decisions.md A15).
- The teacher can see who opened the link, who joined, and who started. They can resend, revoke an invitation, or disable the link.
- A link stops working after the exam window closes.

Details (decisions I6 to I34):

- Invitations can be prepared on a draft exam; the emails go out when the exam is published. Once
  the exam is closed or cancelled, nothing about its invitations can change.
- One paste holds up to 200 addresses. Addresses already on the list are skipped and reported.
  Pasting a revoked or denied address again invites it again.
- The open link is one switch with two settings: "Require my approval" and an optional limit on the
  number of students who join through the link. Turning it off stops new link joins only.
- The public page `/exam/<code>` shows the exam's title, organization, type, window and duration,
  and my own state when I am signed in (joined, waiting for approval, revoked). It never shows other
  students.
- Signing in from the join page comes back to it, even before the account has chosen its role
  (I32). "Create account and join" fills the sign-up form with the invited address when the page was
  opened from the invitation email, and the new account comes back to the exam page: always with Google
  or 42, and after an email sign-up when the email is confirmed in the same browser (I23).
- Only students join. An account that has not chosen its role yet becomes a student by joining.
- When a deleted account's email signs up again, Join gives the new account the same invitation,
  unless the deleted account already started the exam (I25).
- The teacher sees a student's name only once that student joins or asks to join. Pasting an address
  never shows whether it has an account.
- A teacher removed from the organization loses access to their exams' invitations.
- The teacher is notified of each request to join; the student is notified when it is approved or
  denied, and when their invitation is revoked.
- The teacher's page shows the paste box with a live check, the open link settings and the list of
  students with search, a status filter, approve, deny, resend, revoke and invite again (I33).
  On wide screens the students list sits on the left and fills the screen height, scrolling inside its
  panel; the paste box and open link settings are stacked in a column on the right.
- **From contacts** opens a list of my contacts who are students, with a name search. I tick the
  ones I want and invite them in one step; they get the same email and notification as a pasted
  address, and their address then shows in my list (I35).
- **Import CSV** reads a `.csv` file (up to 1 MB) in the browser and adds every cell that contains
  `@`, from any column, to the paste box. The live check then shows them like pasted addresses, and
  nothing is sent until I press Send (I36).
- Dropped: the design's **Bounced** status. The app gets no delivery feedback from the mail server, and
  no story asks for it (I21). A teacher fixes a wrong address by revoking and inviting again.

## Location check for on-site exams

**Active rechecks.** A recheck requires the current exam connection credential in the `X-Exam-Connection` header. A request can wait for another transaction while the student reconnects. The server checks the credential again under the Attempt lock before saving, so a previous connection cannot add Location evidence, lock the attempt, or alert the teacher. A missing or stale credential returns `403 EXAM_CONNECTION_REQUIRED`. The server uses PostgreSQL time and the saved personal deadline. The initial Location check in the lobby works before the active exam connection is established.

Stories: US-18, US-23, US-32. Owner: Member 4.

For on-site exams, the student must prove they are in the right place before starting and during the
exam. The teacher picks one or more methods. We recommend map area plus room code.

| Method | How the teacher sets it | How it is checked | Limits |
| --- | --- | --- | --- |
| Map area | Pins the exam hall on a map (or clicks "use my location") and sets a radius (50 to 500 m) | The student's browser shares its location (with permission). The server checks the distance and the accuracy. | Location on laptops can be approximate; location can be faked by a technical student |
| School network | Enters the school's IPv4 or IPv6 CIDR ranges with explicit prefixes | The server checks the student's IP address (the connection IP seen by the server, never an IP sent by the browser) | Does not work if students use mobile data |
| Room code | Shows a 6-digit code on the projector from the live monitor; it changes every 60 seconds | The student types the current code in the lobby; the previous code still works for the first 15 seconds after a change (S14) | The code could be shared by phone for up to 75 seconds |

Rules:

- If the check fails, the student sees why ("You are 1.2 km from the exam hall") and cannot start.
- During a protected on-site exam, the browser sends a check every five minutes when map or school-network verification is enabled. The server evaluates the evidence. A confirmed map result outside the area locks the attempt and raises an `OUT_OF_AREA` alert.
- The teacher can manually waive Location from the live monitor for an eligible on-site student during the entry window. The action is logged.
- We store only the result of the check and the distance, never the student's exact position.

The lobby and recheck endpoints verify and record the applicable methods. An unset or all-off rule
on an open on-site exam is refused as misconfigured. A confirmed `OUT_OF_AREA` recheck locks the
attempt and produces an integrity alert. Room codes and manual admission apply to entry only.
A missing browser position leaves the map check unverified and can still be submitted for the
school-network check. During the exam the browser reads the position only when location access is
already allowed: a permission prompt would make the browser leave fullscreen (S19). The first check is due five minutes after actual Start. The latest
saved active check anchors the next interval, including after reload, reconnect or teacher
unlock. An overdue check runs when eligible fullscreen access returns. Failed requests
use a short retry delay while an ambiguous response is reconciled through Recovery.

## Student dashboard

Story: US-21. Owner: Member 2.

- `/student` greets the student, shows the next exam (an open one first) with its lobby or details, then three
  tabs: Upcoming, Awaiting results and Past (E17). Each row shows the organization, remote or on-site, the
  window and the duration.
- An exam I asked to join shows "Waiting for approval" while it can still be taken; a cancelled exam shows its
  reason.
- `/student/exams/{id}` shows the rules, the window, the duration, the number of questions, and "Go to lobby"
  during the server-observed preparation and entry window. For on-site exams,
  details distinguish entry closing from the common scheduled ending and explain
  that starting late leaves less answering time. Remote duration begins at Start.
- The "In progress" tab includes started Attempts needing attention, and joined exam rows include the
  student's Attempt summary. Scores on past exams still depend on results publication (US-39).

## Teacher dashboard

Story: US-21 (screen `TeacherDashboard`). Owner: Member 2 (decision E18).

- `/teacher` greets the teacher, says how many exams are open or when the next one opens, and links to the
  question bank and to a new exam.
- Counters: Open and upcoming, Drafts, Awaiting review and Live alerts; the first two open the Exams list.
  Every Open and Published exam (filter All / Open / Published; Monitor for an open exam, Invitations
  otherwise), Live alerts, the newest drafts with Continue, and Recent activity (the teacher's 20 newest
  notifications, each opening its page).
- On a wide screen (1280 px or more) the page fits the window and each panel scrolls inside it, with no
  visible scrollbar and a fade at an edge that has more; on a smaller screen the page scrolls and each
  panel has a maximum height.
- Awaiting review: the short answers still waiting for the teacher's review in all their exams (`GET /grading/exams`,
  the same numbers as the Grading page), with how many exams they are in; it opens Grading.
- Live alerts: for each of the teacher's open exams in this organization, the latest alert of every student who has one
  (`GET /exams/{examId}/live-session/attempts?alerts=true`), newest first, each opening that exam's live monitor. The
  counter says how many students are locked and opens Live sessions. They are read when the page loads.
- "Create your first exam" appears only when the teacher has no exam of any status in this organization; a teacher whose
  exams are all closed or have published results sees the dashboard with empty panels.
- Not shown: the analytics summary of the design (dropped; analytics has its own page).

## Live exam

Stories: US-24 to US-27, US-29, US-30, US-33. Owner: Member 2.

- Autosave: each answer is sent over WebSocket as soon as it changes. The server saves it and replies "saved"; the student sees a saved icon.
- Server timer: start and end times live on the server. Changing the computer clock does nothing. When time is up, the server submits the attempt by itself.
- Reconnect: if the connection drops, the page keeps unsent answers and sends them again when it reconnects. The server keeps the newest version of each answer.
- One session: only one live connection per attempt. A second tab or device is refused.
- Live monitor (teacher): every student's status, number of answered questions, time left, and alerts, updated live.
  Each row starts with the student's avatar (initials without one). The table fills the screen height and
  scrolls inside its panel with a sticky header.
- Teacher actions: message one student or all, add time, lock or unlock a student, force-submit, let a student in manually (on-site), end the exam for everyone.

Event names are in [api/socket-events.md](api/socket-events.md).

Built so far: **Live sessions** (`/teacher/live`, decision E19), the teacher's exams open now or starting
today, with Open monitor, Projector code (on-site) or Invitations (remote). The **Live monitor** shows persisted progress, Attempt status, personal time left, violation counts and
the latest alerts. Teachers can search and filter Attempts. During a connection interruption the monitor
retains its last verified snapshot and reconciles on reconnect. It polls every three seconds while
visible. Socket bursts are coalesced, with one follow-up read for changes that arrive during a refresh. **End exam** submits saved answers from
running, disconnected and locked Attempts before closing the Exam. The monitor also supports individual or Exam-wide messaging and per-student Add time, Lock, Unlock,
Force-submit, and Let in. Controls follow the server-reported state. Secure Exam reconciles changes
through Recovery and presents unread teacher messages for acknowledgement. Messages are also
available through the student’s notification inbox.

## Anti-cheating (Secure Exam Mode)

Stories: US-22, US-28, US-31, US-37. Owner: Member 4.

A web page cannot lock the whole computer, so we block what the browser allows and detect and
report the rest. An alert is never proof of cheating: the teacher always decides.

| Protection | What happens |
| --- | --- |
| Fullscreen required | Leaving fullscreen hides the questions until the student returns; alert `FULLSCREEN_EXIT` |
| Tab or window switch | Detected with the time away; alert `TAB_HIDDEN` or `WINDOW_BLUR` |
| Copy, paste, cut, right-click, text selection, print | Blocked where observable and cancelable; observations logged (`COPY_ATTEMPT`, `PASTE_ATTEMPT`, ...) |
| Common shortcuts (Ctrl+C, Ctrl+V, Ctrl+P, F12, ...) | Blocked when the browser allows it; logged as the specific clipboard or print event, or `SHORTCUT_BLOCKED` for other restricted shortcuts |
| Second screen | Checked in the lobby and during the exam: blocks the start at Strict and Maximum; logged at Standard; alert `SECOND_SCREEN`. A browser that cannot report its displays (for example Brave) shows "Not detectable" and is not blocked (S19) |
| Very small window (split screen) | Alert `WINDOW_TOO_SMALL` |
| Second tab or device | Refused; alert `SECOND_SESSION` |
| Heartbeat every 10 seconds | Missing heartbeats mark the student Disconnected; `DISCONNECTED` / `RECONNECTED` logged |
| Different exam per student | Question pool and shuffled order |
| Watermark | Student name and ID shown faintly over the questions |
| Location (on-site) | The browser sends five-minute rechecks for map or school network. A server-confirmed out-of-area map result locks the Attempt and raises `OUT_OF_AREA` |
| Similar answers | After the exam, AI compares short answers between students; flag `SIMILAR_ANSWERS` |

### Security levels (chosen per exam)

| Level | Fullscreen | One screen | Default rule |
| --- | --- | --- | --- |
| Standard | Required | Logged (not required) | Warn only |
| Strict | Required | Required | Lock after 3 violations |
| Maximum | Required | Required | Auto-submit after 1 violation |

Selecting a security level suggests the default rule and threshold above. Teachers can override
both. Loading a saved policy preserves its actual values.

### Lobby (system check before the exam)

- Opens 15 minutes before the exam window starts and stays open until the window ends, for an exam
  that is Published or Open. Before that the student sees when it opens (in UTC); after it, that the
  time to join has passed. An exam without a window cannot be joined yet.
- Every level requires a supported desktop browser. The server checks the request headers and accepts
  desktop Google Chrome and Chromium (S15). The lobby shows **Checking** while the request is in
  progress and displays **Passed** or **Failed** from the server response. Every level also requires
  **fullscreen**, because the exam page hides the questions outside it (S20). Strict and Maximum also
  require **one screen**.
- The student must also be online and tick "I understand the exam rules" before **Continue**.
- An attempt keeps at most 50 saved checks (S13). A suspended organization's lobby refuses checks (S16).
- On an on-site exam the next step is the location check (**Continue to location check**); the room
  code accepts the previous code for 15 seconds after it changes (S14).
- Fixing a problem in the lobby never uses a warning: violations count only during the exam (S17).

### Which events count as a violation (issue #74, S17)

Count: recorded, explained to the student, and one violation added. Log: recorded only.

| Event | Standard | Strict | Maximum |
| --- | --- | --- | --- |
| `TAB_HIDDEN`, `PRINT_ATTEMPT` | Count | Count | Count |
| `FULLSCREEN_EXIT`, `COPY_ATTEMPT`, `PASTE_ATTEMPT`, `CUT_ATTEMPT`, `SECOND_SCREEN` | Log | Count | Count |
| `WINDOW_BLUR` | Log | Count when focus stays away more than 7 s and the tab stays visible; otherwise log | Same as Strict |
| `CONTEXT_MENU`, `SELECT_ATTEMPT`, `SHORTCUT_BLOCKED`, `WINDOW_TOO_SMALL`, `DISCONNECTED`, `RECONNECTED` | Log | Log | Log |
| `SECOND_SESSION` | Refuse and log | Refuse and log | Refuse and log |
| `OUT_OF_AREA` | Lock when confirmed | Lock when confirmed | Lock when confirmed |
| `SIMILAR_ANSWERS` | Flag for review | Flag for review | Flag for review |

- Standard preserves native clipboard and context menus inside answer fields. Strict and Maximum
  block clipboard actions where possible. Text selection in editable controls, navigation, and
  assistive keyboard interaction remain available. Restricted shortcuts cover common print, page
  save, source and developer-tool commands where the browser delivers a cancelable event.
- The student reporter treats a viewport below 640×480 CSS pixels as a small-window episode.
  It uses the browser's extended-screen indicator when available and treats unavailable information
  as unknown. A fullscreen exit concurrent with a tab hide within 150 ms is attributed to the tab hide.
- The browser may send only the 12 browser events; `SECOND_SESSION`, `DISCONNECTED`, `RECONNECTED`,
  `OUT_OF_AREA` and `SIMILAR_ANSWERS` come from the server (a client sending them gets `422`).
- During an active Maximum attempt in fullscreen, the exam page requests
  `navigator.keyboard.lock(['Escape'])` where supported. When granted by the browser, leaving
  fullscreen requires a long press on Esc, reducing accidental fullscreen exits.
- An `OUT_OF_AREA` recheck is confirmed when the map check has a position and its distance from the
  centre is more than the radius plus the reported accuracy, counted for at most 50 m (a missing
  accuracy counts as 50 m), the same margin as the map check. A recheck without a position fails
  but does not lock.
- Event limits per attempt (S18): at most 200 log-only events are saved (later ones are accepted,
  not saved); counted violations are always saved, up to 200 (then `429`). A limit never locks.

### Violation rule (chosen per exam)

- Warn only.
- Lock after N violations (the teacher unlocks or force-submits).
- Auto-submit after N violations (attempt marked Flagged).

### Teacher integrity review (US-37)

The **Integrity** sidebar link and **Integrity review** on the Exams page both open
`/teacher/exams/integrity`. The teacher chooses an exam and opens an affected student's report.
The overview shows one row per exam, with the total alert count and the number of distinct affected
attempts. Opening an exam shows one row per affected attempt. PostgreSQL sorts and paginates both
lists before the API loads the details for the requested page. The lists show exams owned by the
signed-in teacher in organizations where they still have membership.

An attempt appears when it has a counted violation, a `SECOND_SESSION` or `OUT_OF_AREA` alert,
or an integrity case of any source, including manual and similarity cases. An attempt with several
cases, or with both cases and alerts, appears once. Qualifying events determine the alert count and
severity. An attempt with only cases has zero alerts and no alert severity. The attempt list sorts
by highest alert severity, then alert count, with attempt ID as the tie-breaker. **No decision**
means the teacher can choose whether to take action.

The attempt report includes the chronological events, location checks, and similarity summaries,
along with the attempt status, score if available, exam policy, violation count, and any saved
decision. **Refresh report** fetches the evidence and decision availability again. If the server
rejects the save because the attempt state or access changed, the report reloads the current state.
When escalated Similar Answers pairs link the attempt to other attempts of the same exam, a
**Related students** panel below the decision lists them, five per page: students awaiting a
decision first, then by name. Only direct pairs count, open or resolved. Each link opens that
student's report; every attempt needs its own decision, and a decision resolves only that
attempt's cases.
The teacher can accept, apply a penalty, or cancel a submitted attempt when the exam is
closed or in review and the organization is active. A comment is required for a penalty or
cancellation. The student receives a generic review update after the decision is saved. The outcome
and reason stay private until results publication. At publication, an accepted attempt keeps its
score, a penalty deducts points, and a cancelled attempt receives no score.

#### How similarity escalation reaches Integrity Review

```mermaid
flowchart TD
    A["Teacher escalates a similarity pair from Grading"]
    B["In one transaction, the API marks the pair as escalated and opens a linked case for each attempt"]
    C["Each attempt with an integrity case qualifies for review"]
    D["Each attempt with a qualifying alert also qualifies for review"]
    E["Combine cases and alerts into one row per affected attempt"]
    F["The overview shows one row per affected exam with its attempt and alert totals"]
    G["The teacher opens the exam and sees one row per affected attempt"]
    H["The teacher opens an attempt report to review its evidence and cases"]
    I["The teacher can escalate a case to an admin"]

    A --> B --> C --> E
    D --> E
    E --> F --> G --> H --> I
```

If one escalated pair is the exam's only reason for appearing in Integrity Review, the overview
shows one exam with two affected attempts and zero alerts. The two attempts appear as separate rows
when the teacher opens the exam. Escalating a case to an admin is a separate action in the attempt
report.

### Privacy

We record events on the exam page only. No camera, no microphone, no screen recording, no exact
position stored.

Deleting an account erases the profile. The email stays on invitations and the name stays in
notifications already sent and in the audit log (A34). The Privacy Policy lists this.

## AI correction

Stories: US-34 to US-36. Owner: Member 3.

AI runs in our Python service, which calls OpenAI's models through their API (decision G7). Only the
question, the reference answer, the grading notes and the answer text are sent: never a name or an email.

### QCM

1. The answer key comes from the imported file or from the teacher.
2. At grading time, answers are compared with the confirmed key. This is instant and gives the same result every time.
3. A teacher can correct a choice key during grading. The bank key, the selected exam's frozen key and
   the affected automatic scores change together. The key must be valid for both copies. Confirmed final
   scores and published results are preserved.
3. The AI also flags questions where many students chose the same wrong answer, which can mean a mistake in the key.
   The QCM page lists every flagged question at once, each with **Show** and, for a single-answer question,
   **Change key to** the most chosen option. The selected question shows its text, a preview (eye button) with
   its published image and options, and **Make key** on every other option of a single-answer question.

### Short answers

1. The teacher gives a reference answer (and optional grading notes) for each question.
2. After submission, the AI compares each answer with the reference and returns a suggested score, a one-line reason, and a confidence level.
3. Low-confidence suggestions are highlighted so the teacher checks them first.
4. The teacher accepts or changes every score. Nothing is published before the teacher confirms. The teacher makes the final decision.
5. The AI reason is streamed to the teacher word by word (required by the LLM module).
6. On the review page, accepting a suggestion or saving a score opens the next answer that has no score yet.
   Keyboard: A accepts, the number keys pick a score, Enter saves it, ← and → move between answers.

A Closed exam enters In review once it has a submission and every saved answer has a final score.
Short answers require teacher confirmation, and unanswered questions score zero. The Results publish
command checks readiness again under the Exam lock before freezing the results.

## Results and statistics

Stories: US-38 to US-40. Owner: Member 3.

- The teacher publishes results when ready; students get a notification and see their score per question (and corrections if the teacher allows it).
- Statistics per exam: average, score distribution, success rate per question, time spent, number of alerts. Filters by date, group and exam.
- Export: PDF report and CSV grade sheet (US-40).

## Sign in with Google or 42

Stories: US-01, US-02. Owner: Member 1. Decisions A35 to A44.

On the sign-in and sign-up pages, **Continue with Google** and **Continue with 42** are links to the
API (`/api/v1/auth/oauth/{google|42}/start`, with `?next=` when the person came from a page such as
an exam link). Under them: "By continuing with Google or 42 you accept the Terms of Service and the
Privacy Policy" (A39). The provider asks the person to allow Evalune to read their name and email,
then sends the browser back to the API, which signs the person in with a normal Evalune session and
sends the browser to one of these pages (`AuthOAuthCallback`):

| Page | When | What it shows |
| --- | --- | --- |
| `/oauth/{provider}/success` | Signed in | Goes on at once: to the role step for a new account (A21), else to `next` or the dashboard |
| `/oauth/{provider}/confirm?next=…` | An Evalune account with this email has a password | "Link your Google account?": that password, once (A43). Cancel goes back to sign-in |
| `/oauth/{provider}/denied` | The person clicked Cancel at the provider | "Permission was not granted", Try again, Use email instead |
| `/oauth/{provider}/error?code=…` | Anything else (A41) | The reason in plain words, Back to sign in |

Rules:

- The account is found by the provider's own user id, never by the email. The first time, an
  account with the same email is used only when that is safe (A37): a verified account with a
  password asks for that password; an account whose email was never verified is taken over and its
  password wiped; an account that signs in with the other provider is refused with "use the other
  provider". A new account has no password, its email is verified, and it starts at the role step.
- Google must say the email is verified (A38). 42 emails are trusted.
- Nothing from the provider is kept except its user id and, for a new account, its picture as the
  avatar (checked like an upload; skipped if it cannot be used). No token is kept (A44).
- An account without a password cannot sign in with a password (same answer as a wrong password,
  A17); "Forgot password" tells it to use its provider (A24). Linking or unlinking a provider is
  done from the profile (A45).
- A provider whose client id and secret are not set on the server is off: its button leads to the
  error page.

## Profile

Story: US-03. Owner: Member 1.

A user changes their name and their avatar. The email and the role are shown but cannot be changed
(decision A25). An email is never changed, by an admin either (A33). Without an avatar, the initials are shown. Replacing or removing an avatar deletes
the old image.

The "Sign-in methods" card lists the password and the Google and 42 accounts (A45). A provider that
is not linked has **Link**: the person goes through Google or 42 and comes back to the profile with
"Google account linked". A linked one has **Unlink**, after a confirmation, except when it is the
only way to sign in ("your only way to sign in"). An account without a password says "No password.
You sign in with Google or 42." and has no password button.

The "Appearance" card picks **Light**, **Dark** or **Match device** (the default, which follows the
device's setting). The account menu has the same switch in one click (**Dark mode** / **Light mode**).
The choice is kept in this browser and themes every signed-in page; public pages stay light (A55).

## Contacts

Story: US-04. Owner: Member 1. Rules: decisions.md A10 and A27 to A32.

- Students and teachers have contacts; admins do not. A contact needs the other person's consent:
  "Send request" puts it in their **Incoming** tab and in my **Sent** tab. They accept or decline;
  I can cancel while it is pending. The person asked gets a notification, and so does the sender when
  it is accepted. Declining, cancelling and removing notify nobody.
- **Add contact** finds people whose name starts with what I type, or by their exact email (at
  least 3 characters), so nobody can list every user (A10). Each result shows what to do next: Send request, Accept (they asked me first),
  Requested, or Contact. Lists show names and avatars, never email addresses. Suspended and deleted
  accounts are not shown.
- The **Contacts** tab lists accepted contacts by name, 25 at a time ("Load more"), with a search box
  that the server filters. Each contact shows a dot and "Online", "Last seen 5 minutes ago" or
  "Offline". The dot changes live when they open or close their last tab; only accepted contacts see
  each other's status.
- A teacher can invite contacts to an exam (students) or to their organization (teachers) without
  typing their address (I35).
- Removing a contact asks first and removes it for both people. Deleting an account removes its
  contacts and requests.

## Organizations

Stories: US-05, US-06. Owner: Member 1. Rules: decisions.md O1 to O15.

- Every exam belongs to an organization. A teacher creates one (name of 3 to 100 characters) and
  becomes its Owner; a teacher may belong to several.
- A teacher in several organizations picks the one to work in from the **switcher** at the top of
  the sidebar; its menu also has **Create organization**. Members, Settings and the sidebar follow
  that choice, which this browser remembers (O15).
- The Owner invites colleagues by email, up to 20 addresses at a time. Each one gets a link valid
  7 days and joins as a Member. "Resend" sends a new link; "revoke" stops the link.
- In the same dialog, **From contacts** lists the Owner's contacts who are teachers; the ones ticked
  are invited exactly as if their address had been typed (I35).
- Only the invited address can accept, once its email is verified. Someone without an account signs
  up first and is made a teacher when they accept.
- The Owner can rename the organization, hand the Owner role to a member, remove a member, or delete
  the organization. Members see the organization and its member list only.
- A removed teacher loses access on their next request. Their questions and exams stay, still theirs.
  Their open pages update at once: a teacher made Owner, or removed, sees the change without reloading.
  Removing a teacher, or deleting the organization, is refused while an exam concerned is Published,
  Open, Closed or In review.
- Deleting keeps exams and results, so students keep their grades.

## Notifications

Story: US-41. Owner: Member 1.

Every create, update and delete that concerns a user sends a notification: a toast on screen and an
entry in the notification center. Examples: invitation received, exam opens in 15 minutes, exam
submitted, results published, alert on a student (teacher), member added to an organization.

The notification is saved with the change it describes, so a change that fails never notifies. It
appears at once on every open tab of the user (toast and bell), and in the center on every device.
A tab that was closed or offline misses the toast but not the notification. The center lists the
newest first, with the tabs All, Unread, Alerts and Updates, "mark as read" and "mark all as read".

## Files

Story: US-42. Owner: Member 1.

Avatars, question images and import files. Images: PNG, JPG or WebP, up to 2 MB for an avatar and
5 MB for a question image; import files: .docx or .csv up to 10 MB (PDF is not accepted yet; decision
F3). Type and size are checked on both the client and the server, and the server also checks that
the content really is that type. Images are stored as WebP without their metadata (no location from
photos); an avatar becomes a 512×512 square and must be at least 256 px. Uploads show a preview and a
progress bar, and can be deleted.

Every upload has a purpose. Students and admins upload only an avatar; teachers upload avatars,
question images and import files. A file is deleted only by its owner, and only when nothing uses it.

A file is shown through a link that works for 10 to 20 minutes. The page asks for a new one when it
reloads, so a copied link stops working soon after.

## Failure handling

| Situation | What the platform does |
| --- | --- |
| The file cannot be read or some questions are unclear | The preview marks those questions in red; the teacher fixes or deletes them before publishing |
| The student's internet drops for a moment | The page shows "reconnecting" and keeps unsent answers in memory, then sends them. The event is logged. |
| The student refreshes or reopens the browser | They return to where they were. The timer did not stop. The event is logged. |
| The student opens the exam on a second tab or device | The second one is refused and the attempt gets an alert |
| On-site: the location check fails | The student cannot start; they see why. The teacher can let them in manually from the monitor. |
| On-site: the student leaves the area during the exam | The server locks the attempt and alerts the teacher, who unlocks or force-submits it |
| The AI service is down | QCM with a confirmed answer key are still corrected. AI suggestions wait in a queue and run when the service is back. |
