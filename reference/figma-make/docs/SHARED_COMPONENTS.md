# Shared components

Shared assets have one primary owner and explicit consumers.

| Component | Primary owner | Consumers | Variants | States | Accessibility | Source | Data interface |
|---|---|---|---|---|---|---|---|
| Evalune logo | Member 1 | All members | Brand, mark, inverse | Default, compact | Accessible name when linked | src/foundations/Logo.tsx | Presentation props |
| Design tokens | Member 4 | All members | Light, dark | Default, focus, reduced motion | WCAG AA contrast; visible focus | src/index.css | CSS custom properties |
| Typography | Member 4 | All members | Display, title, section, body, meta, mono | Responsive sizes | Semantic hierarchy | src/index.css | Tailwind theme tokens |
| SVG icon system | Member 4 | All members | Named icons, sizes | Decorative, labeled | aria-hidden or accessible label | src/foundations/Icons.tsx | IconName |
| Buttons | Member 4 | All members | Primary, secondary, tertiary, danger, success | Default, hover, disabled, loading | Keyboard and focus-visible | src/components/ui.tsx | ButtonHTMLAttributes |
| Inputs & form validation | Member 1 | Members 1–4 | Input, textarea, select, checkbox, radio, switch | Default, invalid, disabled | Labels and described errors | src/components/ui.tsx | Native input props |
| Status chips | Member 2 | Members 2–4 | Exam, attempt, semantic tones | All domain statuses | Text and icon, not color alone | src/components/ui.tsx | ExamStatus \| AttemptStatus |
| Tables & pagination | Member 4 | Members 1–4 | Sortable, selectable, paginated | Loading, empty, populated | Table semantics and aria-sort | src/components/ui.tsx | Column and page props |
| Dialogs & drawers | Member 4 | Members 1–4 | Confirm, destructive, side drawer | Open, pending, error | Focus management and Escape | src/components/ui.tsx | Dialog content props |
| Toasts & notifications | Member 1 | Members 1–4 | Success, info, warning, error | Unread, read, timed | Status announcements and dismiss | src/components/ui.tsx; src/components/shells.tsx | Toast \| Notice |
| Search | Member 2 | Members 1–4 | Inline, command search | Empty, results | Search label and keyboard support | src/components/ui.tsx; src/components/shells.tsx | Search query |
| Uploads | Member 1 | Members 1 and 3 | Avatar, file, import | Idle, progress, invalid, success | File type/size errors in text | src/components/ui.tsx | File metadata |
| Charts | Member 3 | Members 3 and 4 | Bar, distribution, trend | Loading, empty, filtered | Text summaries and labels | src/components/ui.tsx | Series data |
| Maps | Member 4 | Members 2 and 4 | Radius, student marker | Inside, outside, denied | Non-map textual result | src/features/teacher-organization/wizard.tsx | Radius and coordinates |
| Application shells | Member 4 | All members | Public, auth, admin, teacher, student, exam | Desktop, mobile, compact | Landmarks and skip target | src/components/shells.tsx | Role and children |
| Route guards | Member 4 | All members | Public, role restricted | Allowed, forbidden, signed out | Clear recovery action | src/App.tsx | ScreenEntry.roles |
| Demo data types | Member 4 | All members | Seed records | Populated and edge data | Non-sensitive fixtures | src/data/sample.ts | Domain fixture types |
| User and role types | Member 1 | All members | Admin, owner, member, student, visitor | Active, suspended | Authorization is server-enforced | src/lib/store.tsx | Role |
| Examination types | Member 2 | Members 2–4 | Remote, on-site; lifecycle statuses | Draft through published | Status text plus icon | src/data/sample.ts | Exam |
| Attempt types | Member 2 | Members 2–4 | Attempt lifecycle | Ready through graded | Status text plus icon | src/data/sample.ts | LiveStudent \| AttemptStatus |
| WebSocket event contracts | Member 2 | Members 1–4 | Presence, timer, autosave, integrity, monitor | Connected, reconnecting, stale | Announce consequential updates | src/features/exam-session/screens.tsx | Documented event payloads |
