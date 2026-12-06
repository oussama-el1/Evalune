# Evalune documentation

These documents describe what we build and how. They come from the project specification and are
the reference for the whole team. If the code and a document disagree, fix one of them in the same
pull request. If two documents disagree, or a document says nothing about what you need, tell the
team before you build anything.

## Reading order

The first time, read the documents in this order. Each one builds on the ones before it.

| # | Document | What you learn | Come back to it when |
| --- | --- | --- | --- |
| 1 | [project-overview.md](project-overview.md) | The product, scope, roles, exam lifecycle, statuses, evaluation modules | You need the big picture |
| 2 | [user-stories.md](user-stories.md) | The 43 MVP stories with their acceptance criteria, owners and screens | You pick up a ticket |
| 3 | [features.md](features.md) | How each feature behaves: import, location check, Secure Exam Mode, AI, failures | You implement a feature |
| 4 | [ownership.md](ownership.md) | Team roles, code owners, backlog per member | You work outside your own area |
| 5 | [architecture.md](architecture.md) | Containers, repository layout, backend modules, how to run the project | You add a module or call another module |
| 6 | [database.md](database.md) | Tables, owners, enumerations, migration rules | You change `schema.prisma` |
| 6b | [decisions.md](decisions.md) | Why the data model and the open product rules are the way they are; every decision with its reason | You wonder why a table or rule looks the way it does |
| 7 | [authorization-matrix.md](authorization-matrix.md) | Who may do what, and the response codes | You add a route, a socket event or a page |
| 8 | [api/openapi.yaml](api/openapi.yaml) | Every HTTP route, with its owner, module, stories and errors | You build or call an endpoint |
| 9 | [api/socket-events.md](api/socket-events.md) | Socket.IO events and connection rules | You work on the live exam, the monitor or notifications |
| 10 | [api/ai-service.md](api/ai-service.md) | Routes and rules of the internal AI service | You work on import, grading or similarity |
| 11 | [design-handoff.md](design-handoff.md) | How to turn the prototype into production pages | You build a page |
| 11b | [ui-components.md](ui-components.md) | The shared blocks and helpers (toasts, uploads, dialogs, menus, live notifications), with pictures and code | You build a page |

`api/openapi.yaml` is long. Read its `info` and `tags` sections, then search `x-owner: Member N`
for your own routes.

After these, open the design prototype's reference files in `reference/figma-make/docs/`: screen
manifest, page ownership, shared components and cross-team dependencies.
