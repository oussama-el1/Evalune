# apps/web: React + Vite frontend

Built to static files and served by Nginx (`infra/docker/proxy.Dockerfile`).

```
src/
├── app/         # router, layouts, role guards
├── features/    # one folder per feature, owner in each README
├── components/  # shared inside this app
├── lib/         # API client, socket client, auth
└── styles/
```

Dev: `pnpm dev:web` from the repo root (http://localhost:5173, proxies `/api` to :3000).

Tests: frontend tests are local only. Write a `*.test.tsx` next to the page, run
`pnpm --filter @evalune/web test` (or `test:watch` while coding), then delete it before committing.
Render a page at a URL with `renderRoute('/privacy')` from `src/test/renderRoute.tsx`.
