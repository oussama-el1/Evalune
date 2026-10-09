# Socket.IO events

Live exam, live monitor, notifications and presence run over Socket.IO at `/socket.io`. Event names
are fixed so frontend and backend match. **Names and payload types live in `packages/contracts`**
(`sessions.ts`, `integrity.ts`, …); this page is the human-readable index. Do not add or rename an
event without telling the team and updating both.

## Connection rules

- Every connection authenticates with the session cookie; unauthenticated sockets are refused.
- The server checks organization / exam / attempt access with Member 4's guards before joining a room.
- Rooms: one per attempt (its student) and one per exam for authorized teachers, plus one per user
  for notifications and presence.
- Only one live connection per attempt. A second tab or device is refused and raises `SECOND_SESSION`.
- On reconnect the client re-sends `exam:join`; the server returns the authoritative snapshot.

Who may emit or receive each event: [../authorization-matrix.md](../authorization-matrix.md#socket-events).

## Events

| Event | Direction | Carries / acknowledgement | Owner | Stories |
| --- | --- | --- | --- | --- |
| `exam:join` | student → server | Enter the lobby or reconnect. Ack: current attempt snapshot and gate / session state | Member 2 | US-24, US-27 |
| `exam:started` | server → student | Questions in this student's order, `serverNow`, `endsAt` | Member 2 | US-24, US-26 |
| `answer:save` | student → server | One answer with a version. Ack: `{ questionId, version, savedAt }`; stale versions rejected | Member 2 | US-25, US-27 |
| `attempt:submit` | student → server | Final submit. Ack: immutable submission result | Member 2 | US-29 |
| `heartbeat` | student → server | "Still here", every 10 s; missing beats mark the student Disconnected | Member 4 | US-28, US-30 |
| `integrity:event` | student → server | One anti-cheating event (codes in [../database.md](../database.md#enumerations)) | Member 4 | US-28, US-31 |
| `location:check` | student → server | Location or room code result | Member 4 | US-23 |
| `monitor:update` | server → teacher | Status, answered count, connection and alerts of one student | Member 2 | US-30, US-31 |
| `teacher:action` | teacher → server | Message, add time, lock, unlock, submit, let in. Ack: audited command result | Member 2 | US-33 |
| `attempt:locked` | server → student | Reason and warnings remaining | Member 2 | US-28, US-33 |
| `attempt:unlocked` | server → student | New state | Member 2 | US-33 |
| `time:changed` | server → student | New authoritative `endsAt` | Member 2 | US-26, US-33 |
| `notification:new` | server → user | New notification | Member 1 | US-41 |
| `presence:update` | server → users | A contact went online or offline | Member 1 | US-04 |

Member 4 calculates the outcome of integrity events, then calls Member 2's lock / unlock / submit
commands. Member 2 includes the resulting alerts in `monitor:update`.

## HTTP fallbacks

Some live operations also have an HTTP route for recovery or batching (see [openapi.yaml](openapi.yaml)):
`GET /attempts/{attemptId}` (recover state), `PUT /attempts/{attemptId}/answers/{questionId}`
(idempotent autosave), `POST /attempts/{attemptId}/submit`, `POST /attempts/{attemptId}/integrity-events`
(batch ingestion), `POST /attempts/{attemptId}/location-recheck`.
