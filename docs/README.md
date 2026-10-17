# Evalune documentation

These documents describe what we build and how. They come from the project specification and are
the reference for the whole team. If the code and a document disagree, fix one of them in the same
pull request. If two documents disagree, tell the team before you build anything.

## Documents

| Document | Contents | Read it when |
| --- | --- | --- |
| [project-overview.md](project-overview.md) | The product, scope, roles, exam lifecycle, statuses, evaluation modules | You join the project |
| [user-stories.md](user-stories.md) | The 43 MVP stories with their acceptance criteria, owners and screens | You pick up a ticket |
| [features.md](features.md) | How each feature behaves: import, location check, Secure Exam Mode, AI, failures | You implement a feature |
| [architecture.md](architecture.md) | Containers, repository layout, backend modules, how to run the project | You add a module or call another module |
| [database.md](database.md) | Tables, owners, enumerations, migration rules | You change `schema.prisma` |
| [authorization-matrix.md](authorization-matrix.md) | Who may do what, and the response codes | You add a route, a socket event or a page |
| [ownership.md](ownership.md) | Team roles, code owners, backlog per member | You work outside your own area |
| [design-handoff.md](design-handoff.md) | How to turn the prototype into production pages | You build a page |
| [api/openapi.yaml](api/openapi.yaml) | Every HTTP route, with its owner, module, stories and errors | You build or call an endpoint |
| [api/socket-events.md](api/socket-events.md) | Socket.IO events and connection rules | You work on the live exam, the monitor or notifications |
| [api/ai-service.md](api/ai-service.md) | Routes and rules of the internal AI service | You work on import, grading or similarity |

The design prototype has its own reference files in `reference/figma-make/docs/`: screen manifest,
page ownership, shared components and cross-team dependencies.

## Decisions

Questions the specification left open, and the answer the Product Owner (Member 1) chose. The docs
linked in each line already follow the decision. To reopen one, raise it with the Product Owner; to
add a new open question, mark the cell **TBD** in the matching doc and list it here.

| # | Question | Decision |
| --- | --- | --- |
| D1 | A story owner and its screen owner differ (US-18, US-28, US-32) | The story owner builds the API and the rules; the screen owner builds the page on that API ([user-stories.md](user-stories.md))
| D2 | Export formats | PDF and CSV for US-40. JSON and XML only for the "Data export and import" bonus module ([features.md](features.md#results-and-statistics))
| D3 | Cancelled exam status | Added. Only from Published, before the window opens; final ([project-overview.md](project-overview.md#exam-status))
| D4 | Authorization gaps | Questions and exams belong to their creator: no sharing, and an Owner has no access to other teachers' content. Only Owners invite teachers. Admins act on organizations only through `/admin`, and do not use contacts. Upload purposes per role. Resources the user may not see return `404` ([authorization-matrix.md](authorization-matrix.md))
| D5 | Who owns scores on `Answer` | Scores move to a Member 3 table, `AnswerGrade`; `Answer` stays Member 2's ([database.md](database.md#tables-in-the-specification))
| D6 | Tables needed by the API but not modelled | Each has an owner in [database.md](database.md#data-needed-by-the-api-but-not-modelled-yet)
| D7 | Frontend feature folders differ from the prototype's grouping | Keep the folders in [ownership.md](ownership.md#code-ownership), which match `apps/web/src/features/`
| D8 | The Organization system module promises "delete organizations" but no route existed | `DELETE /organizations/{organizationId}`, Owner only; refused while an exam is Published, Open, Closed or In review; members are notified ([openapi.yaml](api/openapi.yaml), [authorization-matrix.md](authorization-matrix.md#organizations-us-05-us-06))
