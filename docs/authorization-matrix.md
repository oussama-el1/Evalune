# Authorization matrix

Who may do what. The backend enforces every rule: hiding a button in the interface is a convenience,
not a security control. Member 4 builds the guards and policies once, in the `access-control` module,
and every module applies them to its HTTP routes and socket events.

## Actors

| Actor | Definition |
| --- | --- |
| Visitor | Not signed in |
| Student | Signed-in user with the platform role `student` |
| Teacher (Member) | Signed-in teacher with a `member` membership in the organization concerned |
| Teacher (Owner) | Signed-in teacher with an `owner` membership in the organization concerned |
| Exam owner | The teacher who created the exam, while they are a member of its organization (B11) |
| Admin | Platform administrator |

## How to read the tables

| Value | Meaning |
| --- | --- |
| Yes | Allowed |
| No | Refused |
| Own | Allowed only on their own resource |
| Org | Allowed only inside an organization they belong to |
| TBD | To be decided by the team |
| n/a | Does not apply to this actor |

## Response codes

| Case | Code |
| --- | --- |
| No session, or the session has expired | `401` |
| Signed in, but the role or membership check fails on a resource the user is allowed to see | `403` |
| The resource does not exist, or the user is not allowed to see it (another teacher's exam, another organization, another student's attempt) | `404` |
| Valid request, but the lifecycle or a concurrent change does not allow it (for example, publishing a cancelled exam) | `409` |
| Persisted exam publication readiness fails (settings, questions or applicable policies) | `422` with field errors |
| The request body fails validation | `422` |
| A change on an exam of a suspended organization, by someone who could otherwise make it (B12) | `409` |
| Too many attempts (sign-in paused for that email, see decisions.md A18) | `429`, with `Retry-After` |

Every error body is `{ code, message }`, plus `fieldErrors` on a `422` when named body or query
fields failed (decisions.md B14); the codes are listed in
`packages/contracts/src/errors.ts`. A `POST`, `PUT`, `PATCH` or `DELETE` sent from another site
answers `403 ORIGIN_NOT_ALLOWED`. Every route requires a session unless it is marked `@Public()`.

## Accounts and profile (US-01 to US-04, US-41 to US-43)

| Action | Visitor | Student | Teacher | Admin |
| --- | --- | --- | --- | --- |
| Sign up, log in, forgot or reset password, OAuth (Google, 42) | Yes | n/a | n/a | n/a |
| Confirm the email (verification link), resend the link | Yes | Yes | Yes | Yes |
| Log out | No | Yes | Yes | Yes |
| Read own session (a visitor gets `user: null` and the reason, A46) | Yes | Yes | Yes | Yes |
| Choose teacher or student, once after sign-up | No | Yes (until chosen) | No (already chosen) | No |
| View or edit own profile (name) and avatar; the email and role are read-only (A25) | No | Own | Own | Own |
| See own sign-in methods; link or unlink Google or 42 (never the last way to sign in, A45) | No | Own | Own | Own |
| Search users; send, accept, decline or cancel a contact request; remove a contact; see accepted contacts online (A27); only own requests and contacts | No | Own | Own | No |
| Receive `presence:update` | No | Of own accepted contacts | Of own accepted contacts | No |
| Read and mark own notifications | No | Own | Own | Own |
| Upload a file | No | Avatar only | Avatar, question image, import file | Avatar only |
| Read a file's details or delete a file (someone else's answers 404) | No | Own, and delete only when nothing still uses the file | Own, same rule | Own, same rule |
| Open a file's bytes through a signed link (`/files/{id}/content?exp&sig`, 10 to 20 minutes) | Anyone holding a valid link; the module that gives out the link decides who gets one (F5): own avatar, avatars of people you can see, the images of an exam you take or teach | same | same | same |
| Open a live socket (`/socket.io`) and receive own `notification:new` | No | Own | Own | Own |
| Read the Privacy Policy, Terms, status and help pages | Yes | Yes | Yes | Yes |

## Organizations (US-05, US-06)

| Action | Teacher (not a member) | Teacher (Member) | Teacher (Owner) | Admin | Student |
| --- | --- | --- | --- | --- | --- |
| Create an organization (the creator becomes Owner) | Yes | Yes | Yes | No | No |
| View the organization and its member list | No | Yes | Yes | Yes (admin routes) | No |
| Edit organization settings | No | No | Yes | No | No |
| Delete the organization (soft delete; refused while an exam is Published, Open, Closed or In review). The admin uses `DELETE /admin/organizations/{id}`, same rules (O16) | No | No | Yes | Yes | No |
| Invite teachers (by email or from own teacher contacts, I35), resend or revoke an invitation (O11, O13) | No | No | Yes | No | No |
| Accept an organization invitation (only the invited email, verified; a student or admin account gets `403`, O9) | Only if invited | n/a | n/a | No | No |
| Remove a member (access is lost at once; refused with `409` while the member owns an exam that is Published, Open, Closed or In review, O4; the Owner cannot be removed, O10) | No | No | Yes | No | No |
| Transfer ownership, the only way to change a role (O6) | No | No | Yes | No | No |
| Suspend or restore an organization | No | No | No | Yes | No |

Admins do not belong to organizations. They act on them only through the `/admin` routes: view,
suspend, restore and delete (O16).

## Questions and exams (US-12 to US-20)

| Action | Student | Teacher (Member) | Teacher (Owner) | Admin |
| --- | --- | --- | --- | --- |
| Search the question bank of an organization | No | Own questions only | Own questions only | No |
| Create, edit, delete or duplicate questions | No | Own, Org | Own, Org | No |
| Import a .csv or .docx file, edit the preview, save (`POST /exams/{examId}/import-questions`: exam owner, active draft; another teacher's exam gets `404`, a student or an admin gets `403`) | No | Own exam | Own exam | No |
| Download the import templates | No | Yes | Yes | No |
| Create, edit, duplicate, archive or cancel an exam | No | Own | Own | No |
| Set the location rule and the integrity policy | No | Own exam | Own exam | No |
| Publish an exam | No | Own | Own | No |
| See another teacher's exam | No | No (there is no sharing) | No | List only (`/admin/exams`) |
| See the exams of another organization | No | No | No | List only |

Questions and exams belong to the teacher who created them. Being Owner of the organization gives no
access to another teacher's questions, exams, live monitor, grading or results, and there is no
sharing between teachers in the MVP. In the tables below, "Other teacher" is therefore always No.

## Invitations and joining (US-07 to US-10)

| Action | Visitor | Student | Exam owner | Other teacher | Admin |
| --- | --- | --- | --- | --- | --- |
| Read the public exam summary from a link code (no private data) | Yes | Yes | Yes | Yes | Yes |
| Join from a link, or request approval | Must sign up or log in first | Yes, if invited or if the link is open | n/a | n/a | No (admins do not take exams) |
| Invite by email list or from own student contacts (I35), manage the open link, approve or deny, resend, revoke | No | No | Yes | No | No |
| See invitation statuses (opened, joined, started) | No | No | Yes | No | No |

Invite-only exams accept only the invited email addresses. Revoked invitations and links stop working
at once, and every link stops working when the exam window closes.

## Taking an exam (US-21 to US-29)

| Action | Student (invited or approved, own attempt) | Other student | Teacher | Admin |
| --- | --- | --- | --- | --- |
| See upcoming exams on their dashboard | Yes | n/a | n/a | n/a |
| Prepare the attempt, run the system and location checks | Yes | No | No | No |
| Acknowledge the Exam rules for the own Attempt | Yes, before start | No | No | No |
| Start, only after every check passes and inside the time window | Yes | No | No | No |
| Save answers, submit, send heartbeats and integrity events | Yes, while the attempt is In progress | No | No | No |
| Open a second live connection on the same attempt | No (refused, raises `SECOND_SESSION`) | No | n/a | n/a |

## Live monitor and teacher actions (US-30 to US-33)

| Action | Exam owner | Other teacher (same organization) | Admin | Student |
| --- | --- | --- | --- | --- |
| Initialize the monitor (does not open the Exam), later end the live session, see monitor rows and alerts | Yes | No | Active sessions list only | No |
| Message, add time, lock, unlock, force-submit, admit manually | Yes (always audited) | No | No | No |
| Show the rotating room code | Yes | No | No | No |
| Revoke an auth or exam session | No | No | Yes | No |

## Grading, integrity, results and analytics (US-34 to US-40)

| Action | Exam owner | Other teacher (same organization) | Admin | Student |
| --- | --- | --- | --- | --- |
| Grading queue, QCM summary, correct the answer key, regrade | Yes | No | No | No |
| Review short answers, accept or change the AI score | Yes | No | No | No |
| Similar answers: view, dismiss, escalate | Yes | No | No | No |
| Integrity report: read and decide (accept, penalty or cancel, with a comment) | Yes | No | Read the escalated cases (`/admin/integrity-cases`) | No |
| Escalate an integrity case to the platform admin (S5) | Yes, for the exam owner | No | Read the escalated cases | No |
| Publish results | Yes | No | No | No |
| See own results and PDF report | n/a | n/a | n/a | Own, only after publication (before: the state only; another student's exam: `404`) |
| Exam statistics and exports (G13). An export's status and download link: only the teacher who asked (`404` for anyone else) | Yes | No (`404`) | Platform statistics only | No |

## Platform administration (US-11)

| Action | Admin | Anyone else |
| --- | --- | --- |
| Dashboard, user list and detail, edit a user's name | Yes | No |
| Change a user's email (A33) | No | No |
| Change a platform role (applies on the user's next page load) | Yes | No |
| Suspend or restore a user (suspending revokes their sessions), delete or anonymize a user | Yes | No |
| Organizations, exams, sessions, audit log, statistics, settings | Yes | No |
| Take an exam | No | n/a |
