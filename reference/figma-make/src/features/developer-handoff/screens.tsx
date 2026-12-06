import { useMemo, useState } from "react"
import manifest from "../../../docs/screen-manifest.json"
import { Button, Chip, SearchInput, Select, cx } from "../../components/ui"
import { EvaluneLogo } from "../../foundations/Logo"
import Icon from "../../foundations/Icons"
import { navigate } from "../../lib/router"
import { useStore, type Role } from "../../lib/store"

type HandoffScreen = {
  id: string
  title: string
  owner: string
  feature: string
  route: string
  demoRoute: string
  roles: string[]
  userStories: string[]
  breakpoints: string[]
  states: string[]
  routeType: string
  stateType: string
  interactions: string[]
  modalsAndDrawers: string[]
  components: string[]
  requiredData: string[]
  dependencies: string[]
  crossTeamDependencies: string[]
  sourceFile: string
  readyForDevelopment: boolean
  figmaFrames: string[]
}
const screens = manifest as HandoffScreen[]

const developers = ["all", "Member 1", "Member 2", "Member 3", "Member 4"]
const roles = ["all", "admin", "owner", "member", "student", "visitor"]
const figmaPages = [
  "00 — Cover, Sitemap & Flow Map",
  "01 — Foundations & Shared Components",
  "02 — Member 1 — Accounts, Organizations & Invitations",
  "03 — Member 2 — Exam Builder & Live Exam",
  "04 — Member 3 — Import, Grading, Results & Analytics",
  "05 — Member 4 — Admin, Permissions, Security & Location",
  "06 — Cross-Team End-to-End Flows",
  "07 — Edge Cases & Archived States",
]

const shared = [
  ["Evalune logo", "Member 1", "All members", "Brand, mark, inverse", "src/foundations/Logo.tsx"],
  ["Design tokens & typography", "Member 4", "All members", "Light, dark, reduced motion", "src/index.css"],
  ["SVG icon system", "Member 4", "All members", "Named, decorative, labelled", "src/foundations/Icons.tsx"],
  ["Buttons, inputs & validation", "Member 4", "All members", "Default, invalid, disabled, loading", "src/components/ui.tsx"],
  ["Status chips & tables", "Member 2", "Members 1–4", "Domain statuses, sorting, pagination", "src/components/ui.tsx"],
  ["Dialogs, drawers & toasts", "Member 4", "Members 1–4", "Open, pending, destructive", "src/components/ui.tsx"],
  ["Notifications & uploads", "Member 1", "Members 1 and 3", "Unread, progress, invalid, success", "src/components/ui.tsx"],
  ["Search, charts & maps", "Member 3", "Members 2–4", "Empty, filtered, loading", "src/components/ui.tsx"],
  ["Application shells & route guards", "Member 4", "All members", "Public, admin, teacher, student, exam", "src/components/shells.tsx"],
  ["Demo and domain types", "Member 4", "All members", "User, role, exam, attempt", "src/data/sample.ts"],
  ["WebSocket event contracts", "Member 2", "Members 1–4", "Connected, reconnecting, stale", "src/features/exam-session/screens.tsx"],
]

function firstRole(screen: HandoffScreen): Role {
  if (screen.route.startsWith("/admin")) return "admin"
  if (screen.route.startsWith("/student")) return "student"
  if (screen.route.startsWith("/teacher")) return "owner"
  return (screen.roles.includes("visitor") ? "visitor" : screen.roles[0]) as Role
}

function CatalogHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-4 px-5 py-4 lg:px-8">
        <EvaluneLogo size={23} />
        <span className="h-5 w-px bg-line" />
        <div>
          <p className="font-semibold">Developer handoff</p>
          <p className="text-[12px] text-muted">Private · development build only</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Chip tone="warning" icon="lock">Not in production navigation</Chip>
          <Button size="sm" variant="secondary" icon="layers" onClick={() => navigate("/product-map")}>Product map</Button>
        </div>
      </div>
    </header>
  )
}

export default function DeveloperHandoff() {
  const { setRole } = useStore()
  const [search, setSearch] = useState("")
  const [developer, setDeveloper] = useState("all")
  const [role, setRoleFilter] = useState("all")
  const [feature, setFeature] = useState("all")
  const [story, setStory] = useState("all")
  const [viewport, setViewport] = useState("all")
  const [ready, setReady] = useState("all")
  const [routeType, setRouteType] = useState("all")
  const [stateType, setStateType] = useState("all")
  const features = useMemo(() => ["all", ...new Set(screens.map((s) => s.feature))], [])
  const storyIds = useMemo(() => ["all", ...Array.from({ length: 43 }, (_, i) => `US-${String(i + 1).padStart(2, "0")}`)], [])

  const rows = useMemo(() => screens.filter((screen) => {
    const haystack = [screen.id, screen.title, screen.route, screen.feature, screen.owner, ...screen.userStories, ...screen.states].join(" ").toLowerCase()
    return (!search || haystack.includes(search.toLowerCase()))
      && (developer === "all" || screen.owner === developer)
      && (role === "all" || screen.roles.includes(role))
      && (feature === "all" || screen.feature === feature)
      && (story === "all" || screen.userStories.includes(story))
      && (viewport === "all" || screen.breakpoints.some((b) => b.toLowerCase().includes(viewport)))
      && (ready === "all" || String(screen.readyForDevelopment) === ready)
      && (routeType === "all" || screen.routeType === routeType)
      && (stateType === "all" || screen.stateType === stateType)
  }), [search, developer, role, feature, story, viewport, ready, routeType, stateType])

  const open = (screen: HandoffScreen) => {
    setRole(firstRole(screen))
    navigate(screen.demoRoute)
  }
  const counts = [
    ["Total screens", screens.length],
    ...developers.slice(1).map((name) => [name, screens.filter((s) => s.owner === name).length]),
    ["Shared components", shared.length],
    ["Desktop frames", screens.filter((s) => s.breakpoints.some((b) => b.includes("Desktop"))).length],
    ["Mobile frames", screens.filter((s) => s.breakpoints.some((b) => b.includes("Mobile"))).length],
    ["Edge states", screens.reduce((n, s) => n + Math.max(0, s.states.length - 1), 0)],
    ["Stories covered", new Set(screens.flatMap((s) => s.userStories)).size],
  ] as [string, number][]

  return (
    <div className="min-h-screen bg-canvas pb-20">
      <CatalogHeader />
      <main className="mx-auto max-w-[1440px] px-5 py-8 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-meta font-semibold uppercase tracking-[0.08em] text-muted">Assignment source of truth</p>
            <h1 className="mt-1 text-title font-semibold tracking-[-0.015em]">Evalune screen catalog</h1>
            <p className="mt-1 max-w-3xl text-muted">Every implemented route, meaningful state, capture requirement, owner, dependency, and direct demo link. Existing application screens are unchanged.</p>
          </div>
          <Chip tone="success" icon="check">{screens.filter((s) => s.readyForDevelopment).length} ready</Chip>
        </div>

        <section aria-label="Catalog counters" className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-line bg-line md:grid-cols-4 xl:grid-cols-6">
          {counts.map(([label, value]) => <div key={label} className="bg-surface px-4 py-3"><p className="text-[12px] text-muted">{label}</p><p className="mt-1 font-mono text-section font-medium tnum">{value}</p></div>)}
        </section>

        <section aria-labelledby="filters" className="mt-7 rounded-[10px] border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="filters" className="text-card font-semibold">Find screens</h2>
            <p className="font-mono text-[12px] text-muted">{rows.length} of {screens.length} shown</p>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <SearchInput value={search} onChange={setSearch} placeholder="Search screens, routes, stories" className="sm:col-span-2" />
            <Select ariaLabel="Developer" value={developer} onChange={setDeveloper} options={developers} />
            <Select ariaLabel="Role" value={role} onChange={setRoleFilter} options={roles} />
            <Select ariaLabel="Feature" value={feature} onChange={setFeature} options={features} />
            <Select ariaLabel="User story" value={story} onChange={setStory} options={storyIds} />
            <Select ariaLabel="Breakpoint" value={viewport} onChange={setViewport} options={["all", "desktop", "mobile", "projector"]} />
            <Select ariaLabel="Ready status" value={ready} onChange={setReady} options={["all", "true", "false"]} />
            <Select ariaLabel="Route type" value={routeType} onChange={setRouteType} options={["all", "Static", "Parameterized"]} />
            <Select ariaLabel="State type" value={stateType} onChange={setStateType} options={["all", "Default", "Stateful"]} />
          </div>
        </section>

        <section aria-labelledby="screens" className="mt-9">
          <div className="flex items-center justify-between">
            <h2 id="screens" className="text-section font-semibold">Screen assignments</h2>
            <span className="text-meta text-muted">Open actions use seeded demo data</span>
          </div>
          <div className="mt-4 grid gap-3 xl:grid-cols-2">
            {rows.map((screen) => (
              <article key={screen.id} className="rounded-[10px] border border-line bg-surface p-5">
                <div className="flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold text-ever">{screen.id}</span>
                      <Chip tone={screen.readyForDevelopment ? "success" : "warning"} icon={screen.readyForDevelopment ? "check" : "clock"}>{screen.readyForDevelopment ? "Ready" : "Pending"}</Chip>
                    </div>
                    <h3 className="mt-2 text-card font-semibold">{screen.title}</h3>
                    <p className="mt-0.5 font-mono text-[12px] text-muted">{screen.route}</p>
                  </div>
                  <Button size="sm" variant="primary" iconRight="chevronR" onClick={() => open(screen)}>Open screen</Button>
                </div>
                <dl className="mt-4 grid gap-x-5 gap-y-3 border-t border-line pt-4 sm:grid-cols-2">
                  {[
                    ["Owner / feature", `${screen.owner} · ${screen.feature}`],
                    ["Allowed roles", screen.roles.join(", ")],
                    ["User stories", screen.userStories.join(", ") || "Supporting screen"],
                    ["Availability", screen.breakpoints.join(", ")],
                    ["Important states", screen.states.join(", ")],
                    ["Modals / drawers", screen.modalsAndDrawers.join(", ") || "None"],
                    ["Shared components", screen.components.join(", ")],
                    ["Required data", screen.requiredData.join(", ")],
                    ["API / WebSocket", screen.dependencies.join(", ")],
                    ["Cross-team", screen.crossTeamDependencies.join(", ") || "None"],
                  ].map(([term, detail]) => <div key={term}><dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">{term}</dt><dd className="mt-0.5 text-[13px] text-ink-2">{detail}</dd></div>)}
                </dl>
                <div className="mt-4 rounded-md bg-surface-2 px-3 py-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">Source component</p>
                  <p className="mt-0.5 break-all font-mono text-[12px]">{screen.sourceFile}</p>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-[13px] font-medium text-ever">Figma capture names ({screen.figmaFrames.length})</summary>
                  <ul className="mt-2 space-y-1">{screen.figmaFrames.map((frame) => <li key={frame} className="font-mono text-[11px] text-muted">{frame}</li>)}</ul>
                </details>
              </article>
            ))}
          </div>
          {!rows.length && <div className="mt-4 rounded-[10px] border border-line bg-surface py-14 text-center"><Icon name="search" size={24} className="mx-auto text-muted" /><p className="mt-3 font-semibold">No screens match these filters</p><p className="text-meta text-muted">Clear one or more filters to broaden the catalog.</p></div>}
        </section>

        <section aria-labelledby="shared" className="mt-12">
          <h2 id="shared" className="text-section font-semibold">Shared ownership</h2>
          <p className="mt-1 text-muted">Reusable foundations have one primary owner, named consumers, documented variants, states, accessibility requirements, and data interfaces in <span className="font-mono text-[13px]">docs/SHARED_COMPONENTS.md</span>.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shared.map(([name, owner, consumers, variants, source]) => <article key={name} className="rounded-lg border border-line bg-surface p-4"><div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{name}</h3><Chip tone="brand">{owner}</Chip></div><p className="mt-2 text-meta text-muted">{consumers}</p><p className="mt-2 text-[13px]">{variants}</p><p className="mt-3 break-all font-mono text-[11px] text-muted">{source}</p></article>)}</div>
        </section>

        <section aria-labelledby="figma" className="mt-12 rounded-[10px] border border-line bg-surface p-5">
          <h2 id="figma" className="text-section font-semibold">Recommended Figma Design structure</h2>
          <ol className="mt-4 grid gap-2 md:grid-cols-2">{figmaPages.map((page) => <li key={page} className="flex items-center gap-3 rounded-md border border-line bg-surface-2 px-3 py-2.5 text-[14px]"><Icon name="page" size={16} className="text-ever" />{page}</li>)}</ol>
          <p className="mt-4 text-meta text-muted">Frame convention: <span className="font-mono text-ink">MEMBER / FEATURE / SCREEN / BREAKPOINT / STATE</span>. Capture tablet only when structurally different; do not duplicate identical responsive or state layouts.</p>
        </section>
      </main>
    </div>
  )
}
