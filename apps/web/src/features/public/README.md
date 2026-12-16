# public

Owner: Member 1

Public, legal and system pages: welcome (`/`), Privacy Policy (`/privacy`), Terms of Service
(`/terms`), help (`/help`) and the 403, 404, 500 and maintenance pages.
They render inside `PublicLayout` (`src/components/PublicLayout.tsx`).

The welcome page's sections live in `landing/` (decision W9): one file per section; the hero demo
in `QuestionJourney.tsx` and `journey-stages.tsx` with its timeline in `journey-script.ts`; the sample people in
`people.tsx` (photos and credits in `people/`); the red-pen marks and handwriting in `pen.tsx`; the "How it works"
scenes in `scenes.tsx`; the motion hooks in `motion.ts`; the effects in `src/styles/landing.css`, with the handwriting font in `src/styles/fonts/`.

Every public page uses the same paper look (decision W9): `PublicLayout` puts the ruled sheet (`.ev-paper`) behind
them, and `StatusPage`, `legal/LegalDocument.tsx`, `HelpPage.tsx` and `auth/AuthLayout.tsx` reuse the pen and
handwriting parts from `landing/pen.tsx`.
