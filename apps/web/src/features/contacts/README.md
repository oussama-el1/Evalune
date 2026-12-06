# contacts

Owner: Member 1

The Contacts page (US-04, `SharedContacts` / `SharedContactsEmpty` in `reference/figma-make`):
accepted contacts with a live online dot, incoming and sent requests, and the "Add contact" search.
Rules: `docs/decisions.md` A27 to A32. Live presence arrives as `presence:update` through
`NotificationsProvider` (one socket for the whole app).
