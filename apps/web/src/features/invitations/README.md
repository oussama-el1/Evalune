# invitations

Owner: Member 1

Pages, components and hooks for this feature. Port the screens from
`reference/figma-make/src` (see `docs/ownership.md` and `docs/design-handoff.md`).

Built:

- `/exam/:code` (`JoinExamPage.tsx`): the public join page (US-08, US-09). Design `PublicJoinByLink`
  in `reference/figma-make/src/features/public-auth/screens.tsx`. `join-view.ts` decides which
  message and buttons to show from the API answer and the signed-in account; the server decides
  who may join.
