# Authorization matrix

Who may do what. **The backend enforces every rule.** Hiding a button in the UI is a convenience, not
a control. Guards and policies are built once by Member 4 (`access-control` module) and applied by
every module, on HTTP routes and on socket events alike.

Sources: [project-overview.md §Users and roles](project-overview.md#users-and-roles), the user stories,
and the route notes in [api/openapi.yaml](api/openapi.yaml). Cells marked **❓** are not decided by the
specification. Do not guess them: get a decision, then update this file in the same PR.

## Actors

| Actor | Definition |
| --- | --- |
| Visitor | Not signed in |
| Student | Signed-in user with platform role `student` |
| Teacher (Member) | Signed-in teacher with `member` membership in the organization concerned |
| Teacher (Owner) | Signed-in teacher with `owner` membership in the organization concerned |
| Exam owner | The teacher who created the exam (subset of Teacher) |
| Admin | Platform administrator |

Legend: ✅ allowed · ❌ refused · **own** only on their own resource · **org** only inside an organization they belong to · ❓ to confirm.

## Response codes

| Case | Code |
| --- | --- |
| No session or expired session | `401` |
| Signed in but role / membership / ownership check fails | `403` |
| Valid request but invalid state transition (publish invalid exam, submit twice…) | `409` |
| DTO validation fails | `422` |

## Accounts and profile (US-01 to US-04, US-41 to US-43)

| Action | Visitor | Student | Teacher | Admin |
| --- | --- | --- | --- | --- |
| Sign up, log in, forgot / reset password, OAuth (Google, 42) | ✅ | — | — | — |
| Log out, read own session | ❌ | ✅ | ✅ | ✅ |
| View / edit own profile and avatar | ❌ | own | own | own |
| Search users, add / remove contacts, see presence | ❌ | ✅ | ✅ | ❓ (prototype screen roles exclude admin) |
| Read / mark own notifications | ❌ | own | own | own |
| Upload a file | ❌ | ✅ (purpose-restricted ❓) | ✅ | ✅ |
| Read / delete a file | ❌ | own, and only when references allow delete | own, same rule | ❓ |
| Read Privacy Policy, Terms, status, help pages | ✅ | ✅ | ✅ | ✅ |

## Organizations (US-05, US-06)

| Action | Teacher (non-member) | Teacher (Member) | Teacher (Owner) | Admin | Student |
| --- | --- | --- | --- | --- | --- |
| Create an organization (creator becomes Owner) | ✅ | ✅ | ✅ | ❓ | ❌ |
| View organization and member list | ❌ | ✅ | ✅ | ✅ (admin endpoints) | ❌ |
| Edit organization settings | ❌ | ❌ | ✅ | ❓ | ❌ |
| Invite teachers to the organization | ❌ | ❓ | ✅ | ❓ | ❌ |
| Accept an organization invitation | invited only | — | — | — | ❌ |
| Change a member's role / remove a member (access lost at once) | ❌ | ❌ | ✅ | ❓ | ❌ |
| Transfer ownership | ❌ | ❌ | ✅ | ❓ | ❌ |
| Suspend / restore an organization | ❌ | ❌ | ❌ | ✅ | ❌ |

## Questions and exams (US-12 to US-20)

| Action | Student | Teacher (Member) | Teacher (Owner) | Admin |
| --- | --- | --- | --- | --- |
| Search question bank of an organization | ❌ | org ❓ (own only, or whole org bank?) | org | ❌ |
| Create / edit / delete / duplicate questions | ❌ | own, org | own, org; others' ❓ | ❌ |
| Import (.csv / .docx), edit preview, commit | ❌ | own exam | own exam | ❌ |
| Download import templates | ❌ | ✅ | ✅ | ❓ |
| Create / edit / duplicate / archive / cancel exam | ❌ | own | own; others' ❓ | ❌ |
| Set location rule and integrity policy | ❌ | own exam | own exam | ❌ |
| Publish exam | ❌ | own | own | ❌ |
| See another teacher's exam | ❌ | ❌ unless shared (sharing not specified ❓) | ❓ | list only (`/admin/exams`) |
| See exams of another organization | ❌ | ❌ | ❌ | list only |

## Invitations and joining (US-07 to US-10)

| Action | Visitor | Student | Exam owner | Other teacher | Admin |
| --- | --- | --- | --- | --- | --- |
| Read public exam summary from a link code (no private data) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Join from link / request approval | must sign up or log in first | ✅ if invited, or open link | — | — | ❌ (admins do not take exams) |
| Invite by email list, manage open link, approve / deny, resend, revoke | ❌ | ❌ | ✅ | ❌ | ❌ |
| See invitation statuses (opened, joined, started) | ❌ | ❌ | ✅ | ❌ | ❌ |

Invitation-only exams accept only the invited emails. Revoked invitations and links stop working at
once; every link stops working after the exam window closes.

## Taking an exam (US-21 to US-29)

| Action | Student (invited / approved, own attempt) | Other student | Teacher | Admin |
| --- | --- | --- | --- | --- |
| See upcoming exams on own dashboard | ✅ | — | — | — |
| Prepare attempt, system checks, location checks | ✅ | ❌ | ❌ | ❌ |
| Start (only after every gate passes, inside the window) | ✅ | ❌ | ❌ | ❌ |
| Save answers, submit, send heartbeat and integrity events | ✅ while attempt is In progress | ❌ | ❌ | ❌ |
| Open a second live connection on the same attempt | ❌ refused + `SECOND_SESSION` | ❌ | — | — |

## Live monitor and teacher actions (US-30 to US-33)

| Action | Exam owner | Other teacher (same org) | Admin | Student |
| --- | --- | --- | --- | --- |
| Open / end live session, see monitor rows and alerts | ✅ | ❓ | active sessions list only | ❌ |
| Message, add time, lock, unlock, force-submit, admit manually | ✅ (always audited) | ❓ | ❌ | ❌ |
| Show the rotating room code | ✅ | ❓ | ❌ | ❌ |
| Revoke an auth / exam session | ❌ | ❌ | ✅ | ❌ |

## Grading, integrity, results, analytics (US-34 to US-40)

| Action | Exam owner | Other teacher (same org) | Admin | Student |
| --- | --- | --- | --- | --- |
| Grading queue, QCM summary, correct answer key, regrade | ✅ | ❓ | ❌ | ❌ |
| Review short answers, accept / override AI score | ✅ | ❓ | ❌ | ❌ |
| Similar answers: view, dismiss, escalate | ✅ | ❓ | ❌ | ❌ |
| Integrity report: read, decide (accept / penalty / cancel + comment) | ✅ | ❓ | read escalated queue (`/admin/integrity-cases`) | ❌ |
| Publish results | ✅ | ❓ | ❌ | ❌ |
| See own results and PDF report | — | — | — | own, **only after publication** |
| Exam statistics and exports | ✅ | ❓ | platform statistics only | ❌ |

## Platform administration (US-11)

| Action | Admin | Anyone else |
| --- | --- | --- |
| Dashboard, users list / detail, edit safe fields | ✅ | ❌ |
| Change platform role (applies on the user's next page load) | ✅ | ❌ |
| Suspend / restore user (suspend revokes sessions), delete / anonymize user | ✅ | ❌ |
| Organizations, exams, sessions, audit log, statistics, settings | ✅ | ❌ |
| Take an exam | ❌ | — |

## Socket events

Every connection authenticates the session. The server puts each socket only in rooms it is allowed
to join: one room per attempt (the student who owns it) and teacher rooms for exams the teacher may
monitor. Full list: [api/socket-events.md](api/socket-events.md).

| Event | Who may emit | Who receives |
| --- | --- | --- |
| `exam:join`, `answer:save`, `attempt:submit`, `heartbeat`, `integrity:event`, `location:check` | The student who owns the attempt | Server |
| `teacher:action` | Teachers allowed to act on that exam (exam owner; others ❓) | Server |
| `exam:started`, `attempt:locked`, `attempt:unlocked`, `time:changed` | Server | The attempt's student |
| `monitor:update` | Server | Teachers allowed to monitor that exam |
| `notification:new` | Server | The notified user |
| `presence:update` | Server | Users who have the person as a contact |

## Data that must never leak

- Hidden scores, correct answers, answer keys and AI suggestions before results are published.
- Other students' answers, grades, integrity events or similarity matches, to a student.
- Exact student coordinates (only the check result and rounded distance are stored).
- Storage paths of files (use authorized metadata and short-lived URLs).
- Password hashes, session tokens, OAuth secrets and redirect configuration.
- Private exam data on the public join page (`/public/exams/join/{code}`).
- The school-network check uses the IP seen by the server, never an IP sent by the browser.

## Required tests for every guarded route or event

Per [AGENTS.md](../AGENTS.md): success, validation (`422`), authorization (`401` and `403` for each
actor that must be refused), and failure (`404` / `409`). Use the factories in `packages/test-utils`.
