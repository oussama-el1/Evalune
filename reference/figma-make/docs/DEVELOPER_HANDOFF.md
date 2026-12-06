# Evalune developer handoff

## Private catalog

Open `#/developer-handoff` in a development build. It is not linked from production navigation and is omitted from the production route manifest. Every Open screen action switches to an allowed demo role and navigates to a concrete route with seeded data.

## Recommended Figma Design structure

- 00 — Cover, Sitemap & Flow Map
- 01 — Foundations & Shared Components
- 02 — Member 1 — Accounts, Organizations & Invitations
- 03 — Member 2 — Exam Builder & Live Exam
- 04 — Member 3 — Import, Grading, Results & Analytics
- 05 — Member 4 — Admin, Permissions, Security & Location
- 06 — Cross-Team End-to-End Flows
- 07 — Edge Cases & Archived States

## Frame naming

Use `MEMBER / FEATURE / SCREEN / BREAKPOINT / STATE`. Exact frame names are provided per entry in `docs/screen-manifest.json` and visible in the catalog. Capture only listed structurally distinct breakpoints and meaningful states.

## Quality gates

- One primary owner per screen; shared work is tracked separately.
- All 43 stories have route coverage.
- Parameterized Open screen links use realistic IDs, providers, codes, and states.
- The catalog is development-only and excluded from normal role navigation.
- Existing screen source, behavior, data, and visual design remain unchanged.
