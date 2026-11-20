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
  on the handshake only (decision N6); the helpers are in `notifications/realtime/socket-auth.ts`.
- Before a socket joins a room, the server checks organization, exam and attempt access with
  Member 4's guards.
- Rooms: one per attempt (for its student), one per exam (for the teachers allowed to monitor it),
  one per user (`user:<userId>`, for notifications and presence) and one per browser session
  (`session:<sessionId>`). Only the server joins rooms.
- A socket is closed when its session ends: sign-out closes that session's sockets, a new sign-in
  on the same browser closes the replaced session's, "sign out everywhere" (password reset,
  suspension) closes all of the user's, and every 5 minutes open sockets are checked again. A user
  keeps at most 10 sockets (the oldest is closed); a message over 16 KB closes the socket.
- Only one live connection per attempt. A second tab or device is refused and raises `SECOND_SESSION`.
- On reconnect, the client sends `exam:join` again and the server returns the current state of the
  attempt.

Access rules for each action are in [../authorization-matrix.md](../authorization-matrix.md).

## Events

| Event | Direction | Content and reply | Owner | Stories |
| --- | --- | --- | --- | --- |
| `exam:join` | Student to server | Enter the lobby or reconnect. Reply: the current attempt state and the status of each check | Member 2 | US-24, US-27 |
| `exam:started` | Server to student | Questions in this student's order, `serverNow`, `endsAt` | Member 2 | US-24, US-26 |
| `answer:save` | Student to server | One answer with a version number. Reply: `{ questionId, version, savedAt }`. Older versions are rejected | Member 2 | US-25, US-27 |
| `attempt:submit` | Student to server | Final submission. Reply: the submission result, which cannot change afterwards | Member 2 | US-29 |
| `heartbeat` | Student to server | Sent every 10 seconds. Missing heartbeats mark the student Disconnected | Member 4 | US-28, US-30 |
| `integrity:event` | Student to server | One anti-cheating event (codes in [../database.md](../database.md#enumerations)) | Member 4 | US-28, US-31 |
| `location:check` | Student to server | Location or room code result | Member 4 | US-23 |
| `monitor:update` | Server to teacher | Status, answered count, connection and alerts of one student | Member 2 | US-30, US-31 |
| `teacher:action` | Teacher to server | Message, add time, lock, unlock, submit, let in. Reply: the result, which is also written to the audit log | Member 2 | US-33 |
| `attempt:locked` | Server to student | Reason and warnings remaining | Member 2 | US-28, US-33 |
| `attempt:unlocked` | Server to student | New state | Member 2 | US-33 |
| `time:changed` | Server to student | The new `endsAt` set by the server | Member 2 | US-26, US-33 |
| `notification:new` | Server to user | A new notification: `NotificationItem` (contracts `ServerToClientEvents`). Sent to the room `user:<id>` after the change commits. Not replayed after a reconnect: fetch `GET /notifications/unread-count` on every connect | Member 1 | US-41 |
| `presence:update` | Server to users | An accepted contact went online or offline: `PresenceUpdate` `{ userId, online, lastSeenAt }` (contracts `ServerToClientEvents`). Sent to the room `user:<id>` of each accepted contact, only when the first socket of `userId` opens or the last one closes (A31). Not replayed after a reconnect: fetch `GET /contacts` on every connect | Member 1 | US-04 |

Member 4 decides the outcome of integrity events and calls Member 2's lock, unlock and submit
commands. Member 2 includes the resulting alerts in `monitor:update`.

## HTTP routes for recovery

Some live operations also have an HTTP route, used to recover state or to send events in batches (see
[openapi.yaml](openapi.yaml)):
`GET /attempts/{attemptId}` (recover state), `PUT /attempts/{attemptId}/answers/{questionId}`
(autosave that is safe to retry), `POST /attempts/{attemptId}/submit`, `POST /attempts/{attemptId}/integrity-events`
(events in batches), `POST /attempts/{attemptId}/location-recheck`.
