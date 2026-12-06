# components

Components used by several features of this app only (layout, menus, page shells).
Components that could be reused anywhere go in `packages/ui`.

`exam/`: the header shared by every page of one exam (`ExamHeader`, decision I34): breadcrumb,
title, status chip, facts, actions menu and section tabs. Mark a tab `built` in `exam-tabs.ts` when
its page exists.
