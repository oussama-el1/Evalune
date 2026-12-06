# Design handoff

How to turn the design prototype into production pages.

## The prototype

`reference/figma-make/` is the clickable design prototype (React 19, Vite, Tailwind v4, demo data).

- Read it and copy from it, but never edit it. It is a reference snapshot, not part of the build.
- It runs on demo data (`src/data/sample.ts`, `src/lib/store.tsx`). Production pages call the real
  API ([api/openapi.yaml](api/openapi.yaml)) and socket events ([api/socket-events.md](api/socket-events.md)).
- Its route guards only hide pages. Real authorization happens on the server
  ([authorization-matrix.md](authorization-matrix.md)).
- Its `src/features/*` folders (`public-auth`, `teacher-organization`, `exam-session`,
  `review-analytics`, `student`, `admin`) are grouped by screen family. Production code goes into the
  per-owner folders of `apps/web/src/features/` ([ownership.md](ownership.md#code-ownership)).
- The `/files` screen is a demo of the upload component and its states, not a separate product area.
  Its API is used inside the profile, question and import pages.
- Public, legal and system pages (welcome, privacy, terms, 403, 404, 500, maintenance, help) are
  mostly static. `/status` calls `GET /api/v1/status`.
- To browse every screen, run the prototype and open `#/developer-handoff`. Each "Open screen"
  button switches to a demo role that may see the screen and opens it with demo data.

The prototype's own reference files are in `reference/figma-make/`:

| File | Contents |
| --- | --- |
| `guidelines/Guidelines.md` | Design rules: style, colors, typography, status display |
| `src/index.css` | Design tokens (CSS variables) to copy into `packages/ui` |
| `docs/screen-manifest.json` | Every screen: ID, owner, route, roles, stories, states, Figma frames |
| `docs/PAGE_OWNERSHIP.md` | The owner of each screen |
| `docs/SHARED_COMPONENTS.md` | Shared components, their owners and variants |
| `docs/CROSS_TEAM_DEPENDENCIES.md` | Screens that depend on another member's API |

## Figma structure

| Page | Contents |
| --- | --- |
| 00 | Cover, sitemap and flow map |
| 01 | Foundations and shared components |
| 02 | Member 1: accounts, organizations and invitations |
| 03 | Member 2: exam builder and live exam |
| 04 | Member 3: import, grading, results and analytics |
| 05 | Member 4: admin, permissions, security and location |
| 06 | Cross-team end-to-end flows |
| 07 | Edge cases and archived states |

Frame names follow `MEMBER / FEATURE / SCREEN / BREAKPOINT / STATE`. The frame names of each screen
are in the `figmaFrames` field of `reference/figma-make/docs/screen-manifest.json`.

## Definition of done for a page

- Matches the prototype screen and every listed state and breakpoint.
- Wired to the real API: loading, empty, success and failure states use real responses.
- Uses the shared components and tokens from `packages/ui`, with no copied variants.
- Is accessible: WCAG AA contrast, visible focus, keyboard support, reduced motion, labelled form
  errors, table semantics, and focus management in dialogs.
- Never fetches data the user's role may not see, even to hide it.
