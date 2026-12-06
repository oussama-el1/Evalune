# live-exam

Owner: Member 2

Pages, components and hooks for this feature. Port the screens from
`reference/figma-make/src` (see `docs/ownership.md` and `docs/design-handoff.md`).

## US-25 Answer autosave

`SecureContent` owns the Answer state for one authenticated Attempt. Question
components can unmount during navigation or fullscreen exit without losing its
in-memory drafts. A reload restores only server-persisted Answers through
Recovery; unacknowledged browser edits are not durable across a reload.

- Choice edits wait 120 ms; Short Answer edits wait 650 ms after the latest
  keystroke. At most two Questions have PUT requests in flight. Writes for one
  Question are serialized.
- A dispatched Answer operation has an immutable payload and version. The first
  write is version 1; subsequent writes use the latest acknowledged or recovered
  version plus one. Transport retries reuse the same operation, up to three sends
  before Recovery. Recovery can authorize one further same-version send when it
  proves the operation did not commit.
- A newer local edit remains visible after an older acknowledgement. A newer
  authoritative server version stops automatic writes until the student chooses
  whether to keep the local edit or use the saved Answer.
- The aggregate status is saved only when every effective Answer agrees with its
  acknowledged state and no operation remains unresolved. US-29 can use
  `AnswerAutosave.hasUnresolved()` when implementing submission.
