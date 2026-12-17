# Shared UI pieces

What you can reuse when you build a page, with a picture and the few lines you need. Two places:

- **`packages/ui`**: display blocks, imported from `@evalune/ui`. They never call the API: you give
  them data and they tell you what the user did (callback props).
- **`apps/web/src`**: the app's helpers that talk to the session and the API (toasts, uploads, live
  notifications, `api()`).

Every block is keyboard and screen-reader ready (names, focus, live regions); keep it that way when you
use them: give buttons and fields a real `label`.

## In the web app

### Toasts: `useToast()`

![toasts](images/ui/toasts.png)

```tsx
import { useToast } from '@/components/toast/ToastProvider'

const toast = useToast()
toast.show({ tone: 'success', title: 'Exam saved' })
toast.show({ tone: 'error', title: "Couldn't save the exam", body: error.message })
toast.show({ tone: 'info', title: 'Biology midterm is published', action: { label: 'Open', to: '/student' } })
```

Tones `success` · `info` · `warning` · `error`. At most 3 at once; 5 s (8 s for warnings and errors),
paused while hovered or focused (W5). Use a toast to confirm what the user just did; for a change that
concerns **another** user, send a notification instead (below).

### Upload a file: `@/lib/upload` with `FileUploader`

![file uploader](images/ui/fileuploader.png)

`checkFile(file, purpose)` checks type and size **before** sending (the same `UploadRules` as the API),
`uploadFile(...)` sends it with progress, `deleteFile(fileId)` removes it, and `acceptFor` /
`describeRules` give the `accept` and `hint` of the `FileUploader` that displays it. Examples:
`features/question-editor/QuestionImageField.tsx` and `features/account/AvatarUploader.tsx`.

- Send only the **id** with your form. In your API module:
  `await this.files.assertUsable(fileId, userId, 'question_image')` before saving, and
  `this.files.getDownloadUrl(fileId)` to show it (a signed link; **you** decide who may see it).
- `question_image` and `import_file`: teachers only (403 otherwise). Rules per purpose: decision F3.

### Notifications: `notify()` on the server, `useNotifications()` in the page

When your change concerns **another** user (AGENTS.md):

```ts
let send: SendAfterCommit = () => {}
await this.prisma.$transaction(async (tx) => {
  await tx.exam.update({ … })
  send = await this.notifications.notify(tx, {
    userIds: studentIds, category: 'update', type: 'exam.published',
    title: 'Biology midterm is published', body: 'It opens on 20 Nov at 9:00.', targetUrl: '/student',
  })
})
send() // after the commit: every open tab of those users gets a toast and the bell count
```

`category`: `invite` · `alert` (warning toast) · `update` · `result` · `message`. A change the user
makes to their **own** data gets a toast only (W6).

In a page that shows live data, react to new notifications:

```tsx
import { useNotifications } from '@/features/notifications/NotificationsProvider'

const { unreadCount, subscribe } = useNotifications()
useEffect(() => subscribe((event) => {
  if (event.type === 'new' && event.item.type === 'exam.published') reload()
  if (event.type === 'reconnected') reload() // pushes sent while offline are not replayed
}), [subscribe])
```

The provider already reloads the session (`useSession()`) on every `organization.*` notification and
on every reconnect, so `session.organizations` and the teacher's role stay current when someone else
makes them Owner, removes them, or renames or deletes the organization. Pages that read the session
need nothing extra.

### Calling the API: `api()` and `ApiError`

```tsx
import { api, ApiError } from '@/lib/api'

try {
  const exam = await api<Exam>('/exams', { method: 'POST', body })
} catch (e) {
  if (!(e instanceof ApiError)) throw e
  if (e.code === 'VALIDATION_FAILED') setErrors(e.fieldErrors) // field → messages, for <Field error>
  else if (e.status !== 401) toast.show({ tone: 'error', title: "Couldn't save", body: e.message })
  // 401: the session ended; the app already goes to the sign-in page
}
```

### Your page instead of "coming soon"

Every menu item exists from the start (W2). Add your route in `apps/web/src/app/routes.tsx` (inside the
signed-in branch) **and** its path in `BUILT_PATHS`: the "coming soon" page disappears. The menus are
data in `components/shell/navigation.ts` (owned by Member 4).

## In `packages/ui` (new in the account pages)

Import any of them from `@evalune/ui`.

### Avatar

![avatar](images/ui/avatar.png)

```tsx
<Avatar name={user.name} src={user.avatarUrl} size={40} />
```

The picture, or the initials on a soft colour when there is none (or the link expired). Decorative by
default; pass `label` when it is the only thing that names the person.

### IconButton

![icon button](images/ui/iconbutton.png)

```tsx
<IconButton icon="trash" label="Delete exam.docx" tone="danger" onClick={remove} />
```

`label` is the button's name for screen readers (`aria-label`). Put what it acts on in the label
("Delete exam.docx", not "Delete"). There is no hover tooltip: the shared `Tooltip` was removed
(decision W8) because it could stay stuck on screen or cover nearby controls.

### PageHeader and Panel

![page header and panel](images/ui/pageheader-panel.png)

```tsx
<PageHeader eyebrow="Exams" title="Cell Biology midterm" description="…" actions={<Button variant="primary">Save changes</Button>} />
<Panel title="Personal details" sub="Shown to your teachers" actions={<Button size="sm">Edit</Button>}>…</Panel>
```

`PageHeader` holds the page's only `<h1>`. `Panel` is the white card, named by its title for screen
readers; `padded={false}` for a list that touches the edges.

### EmptyState

![empty state](images/ui/emptystate.png)

```tsx
<EmptyState title="No exams yet" body="Create your first exam to see it here." action={<Button>Create exam</Button>} art="page" />
```

`art`: `page` · `search` · `lock` · `upload`.

### Progress

![progress](images/ui/progress.png)

```tsx
<Progress value={30} label="Upload" />
<Progress value={95} label="Violations" tone="error" />
```

A real progress bar for screen readers (`label` is required). `tone`: `brand` · `warning` · `error`.

### Segmented (tabs)

![segmented](images/ui/segmented.png)

```tsx
<Segmented label="Filter notifications" options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }]} value={tab} onChange={setTab} />
```

One choice among a few; arrow keys move between them. Keep the choice in the address
(`?filter=unread`) when a reload should keep it.

### Menu

![menu](images/ui/menu.png)

```tsx
<Menu
  label="Account menu"
  trigger={(props) => <Button {...props} iconRight="chevronD">Amara Okafor</Button>}
  items={[
    { label: 'Profile', icon: 'user', onSelect: () => navigate('/profile') },
    { label: 'Sign out', icon: 'logout', onSelect: signOut, danger: true },
  ]}
/>
```

Spread `props` on your trigger button: they wire the keyboard (arrows, Escape) and the screen-reader
state.

### Dialog and ConfirmDialog

![confirm dialog](images/ui/confirmdialog.png)

```tsx
<ConfirmDialog
  open={confirming} onClose={() => setConfirming(false)}
  title="Remove avatar?" body="Your initials will be shown instead." confirmLabel="Remove" danger
  onConfirm={async () => { await removeAvatar() }} // stays open (with a spinner) until it finishes; stays open if it throws
/>
<Dialog open={open} onClose={close} title="Invite students" footer={<Button variant="primary">Send</Button>}>…</Dialog>
```

A real modal (`<dialog>`): the page behind is blocked, Escape and a click outside close it, and the
focus goes back to the button that opened it.

### Drawer

```tsx
<Drawer open={!!student} onClose={() => setStudent(null)} title={student.name} description={student.studentId}
  footer={<><Button>Message</Button><Button variant="primary">Unlock</Button></>}>
  …details…
</Drawer>
```

A side panel that slides in from the right (480 px, `size="lg"` for 640 px; full width on a phone). Same
modal behaviour as `Dialog`. Use it to show or edit one row of a list without leaving the page: the live
monitor's student, the admin's user, a question from the question bank.

### FileUploader

The drop zone and file row in the picture above. It only **displays**: you give it an `item` and it
calls `onSelect`, `onCancel`, `onRetry`, `onDelete`. Connect it to the API with `@/lib/upload` (above).

## Colours and dark mode

Signed-in pages follow the user's light or dark choice (Settings → Appearance, or the account menu);
public pages always stay light (A55). Dark mode only swaps the colour tokens in
`packages/ui/src/styles.css`, so a page built with them works in both themes for free:

- Use the token classes (`bg-surface`, `bg-canvas`, `text-ink`, `text-muted`, `border-line`,
  `bg-ever`, `text-oxide`, …), never fixed colours such as `bg-white`, `text-[#3a4240]` or `#fff`.
- Text on a solid accent: `bg-ever text-on-ever`, `bg-oxide text-on-oxide`, `bg-signal text-on-signal`
  (`text-white` turns unreadable in dark mode, where the accents are light).
- The dimmed layer behind a modal: `bg-scrim`.
- Need a one-off? `dark:` follows the theme class, e.g. `bg-ocean-100 dark:bg-ocean-100/40`.
- In code, `useTheme()` from `@/lib/theme` gives `theme` (`light` or `dark`) and `setPreference`.

## Already there (sign-in pages)

![button, chip, field, notice](images/ui/existing.png)

`Button` (`primary` · `secondary` · `tertiary` · `danger`, `loading`, `icon`), `Chip` (a status label),
`Field` + `Input` / `PasswordInput` / `Checkbox` (label, hint, errors linked for screen readers),
`Notice` (a message box), `Icon`.
