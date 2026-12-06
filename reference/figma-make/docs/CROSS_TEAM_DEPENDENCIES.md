# Cross-team dependencies

Dependencies do not change primary page ownership. API labels describe integration boundaries represented by the current demo data.

| Screen | Primary owner | Cross-team dependency | API / WebSocket boundary | Route |
|---|---|---|---|---|
| AdminOrganizationsList | Member 4 | Member 1 — accounts and notifications | Demo data store | `/admin/organizations` |
| AdminOrganizationDetail | Member 4 | Member 1 — accounts and notifications | Demo data store | `/admin/organizations/:id` |
| StudentNotifications | Member 2 | Member 1 — accounts and notifications | Demo data store; Notification API | `/student/notifications` |
| StudentSecureExam | Member 2 | Member 4 — security and permissions | Demo data store; WebSocket event contract; Exam API | `/student/exam/:id/session/:state` |
| DeveloperHandoff | Member 4 | All members — ownership review | Development build only | `/developer-handoff` |
