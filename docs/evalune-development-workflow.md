# Evalune: how we work

This page explains how each of us takes a user story from the board to `main`. It's based on our
docs in `docs/` (mainly `ownership.md`, `architecture.md` and `authorization-matrix.md`). The last
section lists what we still have to agree on together.

- One user story = one branch = one pull request.
- You build the whole feature: the backend route and its tests first, then the page. Until the
  database tables are merged, do it the other way round: the page on mock data first, then the route.
- You only change code in your own area. For anything else, you call the other module's service or
  ask its owner.
- Everything reaches `main` through a reviewed pull request. Nobody pushes to `main` directly.

## Before you start

1. Run the project once in both flows (see the root `README.md`).
2. Read the docs in the order given in `docs/README.md`. At minimum, read the overview, your own
   stories in `user-stories.md`, and your rows in `ownership.md`.
3. Open the board: <https://github.com/users/oussama-el1/projects/1>. There is one card per user
   story (issue #N is US-N), with an owner on each.

## Working on a story, step by step

### 1. Pick a story and claim it

Take a story you own from the board and move its card to **In progress**. Don't take more than one
or two at a time. A half-finished story blocks whoever depends on it.

Before you write code, read the story's **Done when** criteria in `docs/user-stories.md`, its
routes in `docs/api/openapi.yaml` (search for the story id, for example `US-05`), and its rows in
`docs/authorization-matrix.md`.

### 2. Create a branch from an up-to-date `main`

```bash
git switch main
git pull
git switch -c feat/m1-create-organization
```

Name branches `feat/<member>-<short-name>`, for example `feat/m2-exam-settings` or
`fix/m3-import-preview`. If a story is large (invitations, the live exam), split it into smaller
slices, such as one group of routes per branch. Smaller pull requests get reviewed faster and break
less.

### 3. Build the backend first

Your routes need tables, and the tables come first in one pull request from Members 1 and 2 (see
[The order we build in](#the-order-we-build-in)). Until it's merged, start with step 4 on mock data,
then come back here.

In your NestJS module (`apps/api/src/modules/<your-module>/`):

- **The route**, exactly as described in `docs/api/openapi.yaml`. If the contract needs to change,
  update `openapi.yaml` in the same branch so the docs and the code never disagree.
- **A DTO with validation** for every request body and query.
- **Authorization with the shared guards** from `access-control`. The backend decides who sees
  what. Hiding a button in the frontend is not a security rule.
- **Notifications**: every create, update or delete that affects another user calls `notify(...)`.
- **Tests**, written the same day as the code:
  - success
  - validation errors
  - `401` (not logged in) and `403` (logged in but not allowed)
  - failures such as `404` and `409`

Need data from another module? Call that module's exported service. Never query another member's
tables directly.

### 4. Then build the page

In your feature folder (`apps/web/src/features/<your-feature>/`):

- Copy the screen from the prototype in `reference/figma-make/` and adapt it. Never edit the
  prototype itself.
- Use the shared components and tokens from `packages/ui` rather than copying colors and styles.
- Call the real API instead of the prototype's demo data.
- Handle the loading, empty, error and success states.

If the route isn't ready yet, build the page on mock data:

- Shape the mock data exactly like the response in `docs/api/openapi.yaml`, using the types from
  `packages/contracts`.
- Keep every API call in one file, `features/<your-feature>/api.ts`. Switching to the real API then
  means changing that file only.
- If the page needs a different shape, update `openapi.yaml` first and tell the route's owner.
- Until sessions are merged, fake the logged-in user in that same file.

`docs/design-handoff.md` has the details.

### 5. Commit as you go

Make small commits with clear messages, in the format `type(scope): what changed`:

```
feat(organizations): add the create organization route
test(organizations): cover 401, 403 and duplicate names
feat(web): add the create organization page
fix(auth): return the same error for wrong email and wrong password
```

Types: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`. Never commit `.env` files, passwords or
real OAuth credentials. New settings go in `.env.example`.

### 6. Keep your branch up to date

Bring in the latest `main` at least once a day:

```bash
git fetch
git merge origin/main
pnpm --filter @evalune/api prisma:deploy   # if the merge brought new migrations
```

A branch that lives a week and never pulls `main` will be painful to merge.

### 7. Check before opening the pull request

From the repository root:

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Then start the production flow once (`docker compose up --build`) and click through your feature.
It must work there too, not only in the development flow.

### 8. Open a pull request into `main`

Push your branch, open the pull request, and move the card to **In review**. In the description,
write:

- the story id (for example `Closes #5` for US-05, which also links the board card)
- what you built, in two or three lines
- how to test it by hand
- any change to the API contract, the database or shared packages

Ask for a review from the owner of every area you touched (see the rules below).

### 9. Merge and clean up

After approval: merge, delete the branch, and move the card to **Done**. Tick the matching item in
`docs/ownership.md` if there is one.

## Rules for shared areas

Some parts of the repo are used by everyone. Changes there go in **small, separate pull requests**,
and are merged early because others build on them.

| Area | Who reviews |
| --- | --- |
| `apps/api/prisma/schema.prisma` and migrations | Members 1 and 2 (schema owners) |
| `packages/contracts` (shared types, schemas, socket events) | Member 4, plus the owner of the domain |
| Sockets, authentication, Docker, `infra/` | Member 4 |
| Another member's module or feature folder | That member |

Database rules:

- Every schema change comes with a Prisma migration:
  `pnpm --filter @evalune/api prisma:migrate --name <change>`. Commit the new migration folder.
- Add your tables only in your own section of `schema.prisma`.
- Never edit a migration that is already merged. Create a new one instead.

Socket events: any change updates both `packages/contracts` and `docs/api/socket-events.md`.

## When a story belongs to two people

For a few stories (US-18, US-28, US-32), the story owner and the screen owner are different people.
The story owner builds the API and the business rules. The screen owner builds the page on top of
that API. That makes two branches. Agree on the API shape (in `openapi.yaml`) first, so both can
work at the same time.

## The order we build in

Stories depend on each other, so we can't all start anywhere. The order from
`docs/architecture.md`:

1. Members 1 and 2 design the data model and merge it in one pull request: all tables, the first
   migration and a seed script with sample data. Member 4 sets up the guards, the error format, the
   audit format and the Docker infrastructure. Member 3 can start the AI service, which doesn't need
   our tables.
2. Member 1 builds sessions, users, organizations and files. Every other module needs identity and
   organizations.
3. Member 2 builds questions, exams and the attempt states.
4. Members 1 and 2 finish invitations and the student join and start flow.
5. Member 4 adds the location and integrity checks to the attempt lifecycle.
6. Member 3 builds import on top of Member 2's questions.
7. Member 3 builds grading and results, triggered by Member 2's `attempt.submitted` event.
8. Everyone connects notifications, audit events and the real API clients in the frontend.
9. Analytics and exports come last, once the full exam lifecycle passes end-to-end tests.

Until step 1 is merged, everyone else builds pages on mock data (see step 4 above), then the routes
once the tables exist. Later, while you wait for another dependency, do the same: page on mock data
first, then switch to the real API when it's merged.

## When the docs don't answer your question

If a document is silent, or two documents disagree, **stop and ask** in the team chat or at
stand-up before you build. Don't invent a requirement. Cells marked **TBD** in the docs are open
team decisions. Once something is decided, update the doc in the same pull request as the code.

## To agree on together

These are not written in the docs yet. Let's settle them at the next stand-up:

| Question | Proposal |
| --- | --- |
| How many approvals does a pull request need? | One approval from the owner of each area touched |
| How do we merge? | Squash and merge: one clean commit per story on `main` |
| Do we protect `main` on GitHub? | Yes: no direct pushes, pull request and one approval required |
| How do we update branches? | `git merge origin/main` (simpler than rebasing for everyone) |
| Who moves the cards on the board? | The person working on the story; Member 2 keeps the board tidy |
