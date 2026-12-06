# Evalune browser event reporting

**Backend branch:** `feat/m4-integrity-complete`

The exam page reports browser events to `POST /attempts/:attemptId/integrity-events`. A report can use up a warning, lock the attempt, or trigger submission. Reuse the integrity implementation on this branch when connecting the browser detector.

## What the backend already checks

The endpoint rechecks eligibility inside the transaction that processes the events. It locks the exam, organization, invitation, and attempt in that order. It checks that the exam is open and has a schedule, the organization is active, the invitation is eligible, and the attempt belongs to the student and is still in progress. Doing this under locks prevents a concurrent status change between the check and the write.

After acquiring the attempt lock, the endpoint reads PostgreSQL's `clock_timestamp()`, the same clock used by submission. An event arriving at or after the deadline is rejected based on the time of that check.

## Remaining backend change

- **Verify the exam connection.** Two tabs can belong to the same signed-in student. The student ID alone cannot tell which tab owns the active connection. Integrity reporting should validate `x-exam-connection` the same way answer saving and student submission do.

## What happens if the response is lost?

Suppose the browser sends event A. The API records it and locks the attempt, but the response never reaches the browser. The browser sends A again with the same `clientEventId`. Today, the API sees the locked attempt and returns `409` before looking up A. Recovery can tell the student the attempt is locked, but the retry cannot show the original warning.

**Proposed behavior, pending agreement.** An authorized retry of the exact same report should return its original warning and outcome without counting another violation. A new event on the locked attempt should still receive `409`.

## Decisions before implementing the browser detector

- **Overlapping events.** Switching tabs can both hide the page and cause the window to lose focus. Agree which event to report so one action consumes at most one warning.
- **Shortcuts.** Agree on the exact key combinations and whether each should be blocked, reported, or both.
- **Window size.** Define the minimum width and height for `WINDOW_TOO_SMALL`, what to measure (for example, the page viewport in CSS pixels), and whether crossing either minimum triggers a report.
