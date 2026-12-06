# Socket.IO events

The live exam, the live monitor, notifications and presence run over Socket.IO at `/socket.io`.
Event names and payload types are defined in `packages/contracts` (`sessions.ts`, `integrity.ts`
and others), so the frontend and the backend always match. This page is the readable list. Do not add
or rename an event without telling the team and updating both places.

## Connection rules

- Every connection authenticates with the session cookie, with the same rules as the HTTP
  `AuthGuard`: the `Origin` header, when present, must be exactly the app's origin (against
  cross-site WebSocket hijacking), the session must be live and within its absolute limit, and the
  user active. A refused socket gets `connect_error` with `message` = and `data.code` =
  `ORIGIN_NOT_ALLOWED`, `UNAUTHENTICATED`, `SESSION_EXPIRED` or `SESSION_REVOKED`. The session is read
  on the handshake for generic realtime (decision N6). Exam messages revalidate access. The helpers are in `notifications/realtime/socket-auth.ts`.
- Before a socket joins a room, the server checks organization, exam and attempt access with
  Member 4's guards.
- Teacher monitor subscriptions bind each socket to one authorized Exam. Generic rooms include
  one per user (`user:<userId>`, for notifications and presence) and one per browser session
  (`session:<sessionId>`). Only the server joins rooms.
- A socket is closed when its session ends: sign-out closes that session's sockets, a new sign-in
  on the same browser closes the replaced session's, "sign out everywhere" (password reset,
  suspension) closes all of the user's, and every 5 minutes open sockets are checked again. A user
  keeps at most 10 sockets (the oldest socket without an owned exam lease is closed); a message over 16 KB closes the socket.
- Only one live connection per attempt. A second tab or device is refused and raises `SECOND_SESSION`.
- On reconnect, the client sends `exam:join` again and the server returns the current state of the
  attempt.

Access rules for each action are in [../authorization-matrix.md](../authorization-matrix.md).

## Events

| Event | Direction | Content and reply | Owner | Stories |
| --- | --- | --- | --- | --- |
| `exam:join` | Student to server | US-27 implemented: `{attemptId, resumeToken?}`. Reply: `ExamConnectionAck`; use HTTP Recovery for exam content | Member 2 | US-24, US-27 |
| `exam:started` | Server to student | Questions in this student's order, `serverNow`, `endsAt` | Member 2 | US-24, US-26 |
| `answer:save` | Student to server | One answer with a version number. Reply: `{ questionId, version, savedAt }`. Older versions are rejected | Member 2 | US-25, US-27 |
| Student submission | HTTP | `POST /api/v1/attempts/:attemptId/submit` returns the persisted terminal receipt. Timeout runs on the API. | Member 2 | US-29 |
| `heartbeat` | Student to server | US-27 implemented: `{attemptId}` every 10 seconds, reply `ExamConnectionAck`. 30-second grace | Member 2 | US-27 |
| Browser Integrity batch | HTTP | `POST /attempts/{attemptId}/integrity-events` with the current exam connection credential | Member 2 / Member 4 | US-28, US-31 |
| `location:check` | Student to server | Location or room code result | Member 4 | US-23 |
| `monitor:subscribe` | Teacher to server | `{ examId }` → `{ ok }`. Requires an active authenticated teacher, ownership and current organization membership. | Member 2 | US-30 |
| `monitor:update` | Server to teacher | `{ examId }` invalidates the authorized HTTP snapshot after a submission, Integrity alert or explicit exam end. | Member 2 | US-30, US-31 |
| Teacher intervention | HTTP | Teacher-owned POST under `/attempts/{attemptId}/actions` or Exam broadcast under `/exams/{examId}/live-session/actions/message`. The required idempotency key binds the command to its audited receipt. | Member 2 | US-33 |
| `exam:intervention` | Server to the current authenticated exam lease | `{ attemptId }` invalidates protected Recovery after an intervention or committed submission. The heartbeat can also report the persisted deadline so a missed invalidation after Add time triggers Recovery. | Member 2 | US-26, US-29, US-33 |
| `notification:new` | Server to user | A new notification: `NotificationItem` (contracts `ServerToClientEvents`). Sent to the room `user:<id>` after the change commits. Not replayed after a reconnect: fetch `GET /notifications/unread-count` on every connect | Member 1 | US-41 |
| `presence:update` | Server to users | An accepted contact went online or offline: `PresenceUpdate` `{ userId, online, lastSeenAt }` (contracts `ServerToClientEvents`). Sent to the room `user:<id>` of each accepted contact, only when the first socket of `userId` opens or the last one closes (A31). Not replayed after a reconnect: fetch `GET /contacts` on every connect | Member 1 | US-04 |

Member 4 decides the outcome of integrity events and calls Member 2's lock, unlock and submit
commands. ExamSessions consumes committed alerts and signals the subscribed teacher to reload
persisted alert and violation-count data. A committed teacher intervention also invalidates the monitor.
Teacher messages persist in the student’s notification inbox. Generic realtime delivery carries a notice
that a message arrived. Secure Exam reads the message body through the authenticated lease.

## HTTP routes for recovery

Some live operations also have an HTTP route, used to recover state or to send events in batches (see
[openapi.yaml](openapi.yaml)):
`GET /attempts/{attemptId}` (recover state), `PUT /attempts/{attemptId}/answers/{questionId}`
(autosave that is safe to retry), `POST /attempts/{attemptId}/submit`, `POST /attempts/{attemptId}/integrity-events`
(events in batches), `POST /attempts/{attemptId}/location-recheck`.

## US-27 connection implementation

The implemented root-namespace messages are `exam:join {attemptId, resumeToken?}` and
`heartbeat {attemptId}`. Both acknowledge with `ExamConnectionAck` from
`sessions.ts`. Successful replies contain status, serverTime and an opaque resumeToken. Pass the
current token in the X-Exam-Connection header for protected HTTP Recovery and
versioned Answer PUT. Start and credential-free Recovery return lifecycle metadata. The other planned exam messages
in the table remain unavailable.

Member 2 supervises heartbeats every 10 seconds. At 30 seconds without a heartbeat,
a non-overlapping five-second sweep confirms disconnection under the canonical parent locks.
A disconnected transport can be replaced by another authenticated socket for the
same student during grace without a DISCONNECTED/RECONNECTED pair. A still-connected,
healthy owner is never replaced by an independent session. A genuine same-session
reconnect presents its server-issued resumeToken even if the old transport has
not detected network loss yet. Replacement closes the old transport and rotates the token. The token is bound
to the same student and browser session and is kept in document memory. Retired
tokens cannot replace a newer lease. A competing socket receives SECOND_SESSION
and the frontend stops retrying for that entry. Refusal deduplication is scoped
to a live socket and Attempt, with at most 16 refused scopes retained per socket.
Route cleanup disconnects its transport. The server retires HTTP access for
that exact socket while keeping its grace record. An immediate Resume within the
same document can present the last credential for up to 30 seconds if the close
has not arrived yet. Refresh loses this handoff and can join after the previous
transport retires, or after its lease expires.
If the previous transport still owns a healthy lease, return to the dashboard and
resume once it has retired. The refused scope never retries.

The ownership decision and acknowledgement are independent of SECOND_SESSION
event persistence. Refusal schedules one recording attempt per socket and Attempt.
A persistence failure is logged without changing the rejection. The existing
notification callback and shared alert are separately invoked after commit.

Ownership is process-local for the current single API process. Multiple API
processes require coordinated Redis leases before deployment. Process restart
loses supervision leases but preserves all database Attempt data. Status changes
and server Integrity events commit together; existing notification callbacks and
the shared integrity.alert event run after commit. Connection events never count
as violations. Locked, expired and submitted Attempts are never reactivated.
