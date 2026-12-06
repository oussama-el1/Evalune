## Navigating the teacher workspace

The teacher navigation is organized into four groups. Plan contains the Dashboard, Exams, Question bank, and New exam action. Run contains Invitations and Live sessions. Review contains Grading, Integrity, Results, and Analytics. The Organization group shows Members to every member of the organization, and Settings only to its owner. Help is available from the utility navigation.

## Creating questions manually

Use the Question bank or exam editor to create a question manually. Evalune supports QCM with one correct answer, QCM with several correct answers, and short-answer questions. A question can include points, tags, difficulty, and an optional image. QCM questions require answer options and a confirmed answer key. Short-answer questions use a reference answer and can include grading notes for AI scoring.

## Importing exam questions

Open the exam import page and upload a DOCX or CSV file of up to 10 MB. Templates are available for both formats. Evalune shows a preview and marks each imported question as OK, Check, or Error. Edit, remove, or add questions in the preview before saving. Nothing is saved to the exam until the teacher confirms the import.

## Configuring an exam

When preparing an exam, configure its time window, duration, question selection, shuffle behavior, question pool, security level, violation rule, location requirements, and results visibility. Review every section before publishing. Draft exams can still be edited; publishing activates the exam link and notifies invited students.

## Security levels and violation rules

Standard security asks for fullscreen and checks for one screen, with warn-only as the default response. Strict security requires fullscreen and one screen, with locking after three violations by default. Maximum security requires both and locks at the first violation by default. The teacher can choose warn only, lock after a chosen number of violations, or automatically submit after a chosen number of violations.

## Configuring an on-site exam

An on-site exam can use a map area, the school network, a rotating room code, or a combination of these methods. A map radius must be between 50 and 500 metres. The room code contains six digits and changes every 60 seconds. If a student's check fails, the student sees the reason and cannot start unless the teacher lets them in manually. Evalune stores the check result and distance, not the student's exact position.

## Inviting students

An exam can be invite-only or use an open link. For an invite-only exam, paste the students' email addresses and Evalune sends their invitations. An open link can require teacher approval before a student starts. The invitation list shows who opened the link, joined, or started. Teachers can resend or revoke an invitation, approve or deny a pending request, and disable the open link. Exam links stop working when the exam window closes.

## Monitoring a live exam

The Live sessions area shows each student's current status, answered-question count, remaining time, connection state, and integrity alerts. Updates appear while the exam is running. The server controls the timer, so changing a student's computer clock does not affect the exam. A disconnected student can reconnect while the server timer continues.

## Teacher actions during a live exam

From the live monitor, a teacher can message one student or all students, add time, lock or unlock an attempt, force-submit an attempt, manually let a student into an on-site exam, or end the exam for everyone. Teacher actions are logged. Only one live connection is allowed for each student attempt.

## Correcting QCM answers

QCM answers are corrected automatically against the confirmed answer key. A multiple-answer QCM gives full points only when all correct options and no incorrect options are selected, unless proportional partial credit was enabled. If the teacher corrects an incorrect answer key, Evalune can regrade the affected answers.

## Reviewing short-answer scores

Open Grading and select a short answer. Evalune displays the student's answer, the confirmed reference answer, the AI-suggested score, its reason, and its confidence. Low-confidence suggestions should be reviewed first. Accept the suggestion or enter another score and an optional comment. The teacher makes the final grading decision, and no AI suggestion is published automatically.

## Reviewing similar answers

Open the similar answers page for the exam. Evalune displays potentially similar answer pairs side by side with a similarity score. Similarity is evidence for review, not proof of cheating. Dismiss a false positive or escalate the pair for integrity review.

## Reviewing integrity alerts

Open the student's integrity report to see the event timeline. An alert is evidence to review, not proof of cheating. The teacher decides whether to accept the attempt, apply a penalty, or cancel it.

## Publishing results

Open Results and review the publication checklist. Confirm every grade and resolve required integrity decisions before publishing. Students cannot see results before the teacher publishes them. Publishing freezes the results, notifies students, and allows them to view their scores and permitted corrections.

## Viewing analytics and exporting results

Analytics can show the exam average, score distribution, success rate per question, time spent, and number of alerts. Teachers can filter the statistics by date, group, and exam. Reports can be exported as PDF, and grade sheets can be exported as CSV. Export generation may run as a background job before the file is ready.

## Notifications

Evalune displays real-time notification toasts and saves notifications in the notification centre. The centre lists newest items first and includes All, Unread, Alerts, and Updates views. A teacher can mark one notification or all notifications as read. Closing a browser tab may hide a toast, but the saved notification remains available.

## Managing organization members

An organization owner can invite other teachers as members. Owners can view membership and invitation states, change member roles, remove members, and transfer organization ownership. Removing a member removes their organization access. Every member sees the Members page; only the owner sees Organization settings.

## Uploading files

Teachers can upload avatars, question images, and exam import files. Question images can be PNG, JPG, or WebP up to 5 MB. Import files can be DOCX or CSV up to 10 MB; PDF exam import is not supported. Upload types and sizes are checked by both the browser and server. A file can be deleted only by its owner and only when no platform object still uses it.

## When the AI service is unavailable

If the AI service is temporarily unavailable, QCM answers with a confirmed key can still be corrected. Short-answer suggestions and other queued AI work wait and can be retried when the service becomes available again. Teachers remain responsible for confirming every final grade.
