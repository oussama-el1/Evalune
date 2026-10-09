# Evalune documentation

These files are the source of truth for building Evalune. They were split from the project
specification (live version with figures:
<https://claude.ai/code/artifact/0de00e46-b030-49df-88a4-f2767b635994>). When the code and the docs
disagree, fix one of them in the same PR. When two docs disagree, raise it and record it in
[Open issues](#open-issues).

## Map

| File | Answers | Read it when |
| --- | --- | --- |
| [project-overview.md](project-overview.md) | What Evalune is, scope, roles, exam lifecycle, statuses, evaluation modules | Always, once |
| [user-stories.md](user-stories.md) | US-01 to US-43: acceptance criteria, owner, covering screens | Picking up any ticket |
| [features.md](features.md) | Exact behaviour: import formats, location check, Secure Exam Mode, AI, failures | Implementing a feature |
| [architecture.md](architecture.md) | Containers, repo layout, NestJS modules, boundaries, internal events | Adding a module or cross-module call |
| [database.md](database.md) | Tables, owners, enums, migration rules | Touching `schema.prisma` |
| [authorization-matrix.md](authorization-matrix.md) | Who may do what, response codes, data that must never leak | Adding a route, socket event or page |
| [ownership.md](ownership.md) | Team roles, code / API / page owners, cross-team exceptions, backlog | Before editing someone else's area |
| [design-handoff.md](design-handoff.md) | Prototype rules, design tokens, shared components, screen inventory | Building a page |
| [api/openapi.yaml](api/openapi.yaml) | Every HTTP route: owner, module, stories, auth, errors | Building or calling an endpoint |
| [api/conventions.md](api/conventions.md) | HTTP conventions, error format, definition of done for routes | Building an endpoint |
| [api/socket-events.md](api/socket-events.md) | Socket.IO events and connection rules | Live exam, monitor, notifications |
| [api/ai-service.md](api/ai-service.md) | Internal FastAPI routes and AI rules | Import, grading, similarity |
| [design/screen-manifest.json](design/screen-manifest.json) | Machine-readable screen inventory (94 screens) | Tooling, Figma frames |

Repo-level guides: [../README.md](../README.md), [../CONTRIBUTING.md](../CONTRIBUTING.md) (branches,
commits, PRs), [../AGENTS.md](../AGENTS.md) (rules for AI coding agents).

## Keeping docs current

- A PR that changes behaviour, a route, a table, a permission or an owner updates the matching doc.
- `api/openapi.yaml` is the API contract; routes not in it do not exist.
- New requirements go to the Product Owner (Member 1) first, then into `user-stories.md` / `features.md`.
- Mark undecided points as **❓** or list them below; never fill gaps with guesses.

## Open issues

Conflicts and gaps found while splitting the specification. Resolve each one, update the docs, and
delete the line.

1. **Story owner vs screen owner.** US-18 (location settings), US-28 (rule warnings) and US-32
   (projector room code) are Member 4 stories, but their screens (`TeacherExamWizardStep`,
   `StudentSecureExam`, `TeacherProjectorRoomCode`) are owned by Member 2. Current reading: Member 4 owns
   the API and logic, Member 2 the page ([ownership.md §Cross-team exceptions](ownership.md#cross-team-exceptions)).
   Confirm.
2. **Export formats.** MVP and US-40 say PDF and CSV; the "Data export and import" bonus module says
   CSV, JSON and XML; the prototype shows JSON/XML. Decide whether JSON/XML are built (bonus) or removed.
3. **Features beyond the spec.** OAuth (Google, 42), email verification, password reset, ownership
   transfer, user / organization suspension, admin settings, exam cancel and duplicate, and AI routes
   `/answer-key` and `/health` exist in the route inventory and prototype but not in the specification.
   Confirm they are in scope.
4. **Cancelled exam status.** `StudentExamCancelled` and `POST /exams/{examId}/cancel` imply a status
   missing from the exam status table.
5. **Authorization gaps** (marked ❓ in [authorization-matrix.md](authorization-matrix.md)): whether
   an Owner can manage other teachers' exams and grading; whether a Member can invite teachers; how
   exam sharing between teachers works; whether the question bank is shared within an organization;
   admin access to contacts and files; whether "not visible" resources return `403` or `404`.
6. **`Answer` table ownership.** Spec puts scores and AI suggestions on `Answer` (Member 2 module),
   while `schema.prisma` reserves "grades, AI suggestions" for Member 3 ([database.md](database.md)).
7. **Missing tables.** Sessions, OAuth identities, tokens, audit log, similarity pairs, export jobs and
   others are needed by the API but not modelled ([database.md](database.md#data-implied-by-the-api-but-not-yet-modelled)).
8. **Route ambiguity.** `GET /imports/templates/{format}` and `/imports/{importId}/…` share a prefix;
   register the static route first in NestJS or move templates (for example `/import-templates/{format}`).
9. **Frontend folders.** The `apps/web/src/features/` folders (`question-editor`, `secure-exam`, …)
   do not match the prototype's grouping (`teacher-organization`, `exam-session`, …). Decide the final
   layout and update [ownership.md](ownership.md#code-ownership).
