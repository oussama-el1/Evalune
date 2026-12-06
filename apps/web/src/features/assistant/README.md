# assistant (Member 3)

The teacher help assistant (decision G14). A round button at the bottom right of every teacher page opens a
side panel where the teacher asks how to use Evalune; the answer streams in as it is written.

- `TeacherAssistant.tsx`: the button, the panel (`Drawer` from `@evalune/ui`) and the conversation. Mounted once
  in `components/shell/AppLayout.tsx`, for teachers only. The conversation stays while the panel is closed and is
  forgotten on reload; nothing is saved.
- `assistant-api.ts`: `askAssistant(question, { onDelta, signal })` streams `POST /assistant/ask` through the shared
  `lib/event-stream.ts` reader.

Behaviour:
- **Limit:** 5 questions per teacher per minute, enforced by the API. On 429 the panel shows how many seconds
  to wait, keeps the question in the box and disables Send until then.
- **Errors:** AI down (503), a network error or a broken stream show a message with "Try again"; the partial
  answer is dropped. "Stop" cancels the running answer.
- **Accessibility:** Enter sends, Shift+Enter adds a line; the answer is announced once complete (`aria-busy`
  while streaming); Escape or the close button closes the panel and focus returns to the button.

The help content itself is in `apps/ai/knowledge/`.
