# AdminUsersList — Concepts Guide

Every technique used in `AdminUsersList.tsx`, explained so nothing feels like magic.

---

## 1. `useState` — Local Component State

```tsx
const [query, setQuery] = useState('')
const [page, setPage] = useState(1)
const [drawerId, setDrawerId] = useState<string | null>(null)
```

**What it does**: Creates a reactive variable. When you call the setter (`setQuery('...')`), React re-renders the component with the new value.

**Why multiple states**: Each piece of UI state is independent. The search query, the current page, the selected filters, the open drawer — they all change independently. Keeping them separate makes the code easier to reason about.

**The generic syntax `useState<string | null>(null)`**: TypeScript needs to know that `drawerId` can be either a `string` (a user's id) *or* `null` (no drawer open). Without the generic, TS would infer the type as just `null` and reject `setDrawerId('u1')`.

---

## 2. `useMemo` — Expensive Computation Caching

```tsx
const filtered = useMemo(() => {
  return users
    .filter(u => /* ...conditions... */)
    .sort((a, b) => /* ...comparator... */)
}, [query, roleFilter, statusFilter, providerFilter, sort])
```

**What it does**: React calls this function and caches (memoises) the result. It only re-runs when one of the values in the dependency array `[query, roleFilter, ...]` changes.

**Why you need it**: Without `useMemo`, every re-render (e.g., opening a drawer) would re-filter and re-sort the entire users array — even though the filters haven't changed. With 18,000+ users in production, that matters.

**The dependency array**: This is the list of values React watches. If `query` changes → re-filter. If `page` changes → **don't** re-filter (page isn't in the array), just re-slice.

---

## 3. Derived State (No Extra `useState`)

```tsx
const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE)
const drawerUser = users.find(u => u.id === drawerId) ?? null
const activeFilterCount = [roleFilter, ...].filter(v => !v.startsWith('All')).length + (query ? 1 : 0)
```

**The rule**: If a value can be **computed** from existing state, don't store it in another `useState`. Just calculate it during render. This avoids synchronisation bugs (e.g., forgetting to update `totalPages` when `filtered` changes).

- `totalPages` — derived from `filtered.length`
- `rows` — derived from `filtered` + `page`
- `drawerUser` — derived from `drawerId` + `users`
- `activeFilterCount` — derived from the filter states

---

## 4. Controlled Inputs

```tsx
<input value={query} onChange={(e) => setQuery(e.target.value)} />
<select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
```

**What it means**: The input's displayed value is always driven by React state (`query`). When the user types, the `onChange` fires, which updates the state, which re-renders with the new value.

**Why "controlled"**: React is the single source of truth. This lets you do things like resetting all filters with one function (`clearFilters`), or resetting page to 1 whenever a filter changes.

---

## 5. Multi-Select with `string[]` State

```tsx
const [selected, setSelected] = useState<string[]>([])

function toggleRow(id: string) {
  setSelected(prev =>
    prev.includes(id)
      ? prev.filter(x => x !== id)  // remove
      : [...prev, id]               // add
  )
}
```

**The pattern**: Store an array of selected IDs. To check if a row is selected: `selected.includes(r.id)`. To toggle: either filter it out or spread-and-append.

**`prev =>` (functional updater)**: When the new state depends on the old state, always use the function form. This avoids stale-closure bugs when multiple clicks happen rapidly.

**Select all / none**:
```tsx
function toggleAll() {
  setSelected(prev =>
    prev.length === rows.length ? [] : rows.map(r => r.id)
  )
}
```

---

## 6. Event Propagation — `stopPropagation()`

```tsx
<tr onClick={() => setDrawerId(r.id)}>         {/* clicking row opens drawer */}
  <td>
    <span onClick={e => e.stopPropagation()}>   {/* clicking checkbox does NOT open drawer */}
      <input type="checkbox" onChange={() => toggleRow(r.id)} />
    </span>
  </td>
```

**The problem**: Without `stopPropagation()`, clicking the checkbox would fire TWO events: the checkbox `onChange` AND the row `onClick` (because clicks "bubble" up the DOM tree).

**The fix**: `e.stopPropagation()` prevents the click from reaching the `<tr>`, so the checkbox toggles selection without also opening the drawer.

---

## 7. Conditional Rendering

Three patterns used:

```tsx
{/* Pattern 1: && (show or nothing) */}
{activeFilterCount > 0 && <button>Clear filters</button>}

{/* Pattern 2: ternary (show A or B) */}
{rows.length === 0 ? <EmptyState /> : rows.map(r => <Row />)}

{/* Pattern 3: truthiness check for object */}
{drawerUser && <DrawerPanel user={drawerUser} />}
```

- `&&` — renders the right side only when the left is truthy. Used for the "Clear N filters" button and bulk actions bar.
- `? :` — chooses between two alternatives. Used for empty state vs. data rows.
- `drawerUser &&` — `null` is falsy, so the drawer only renders when a user is actually selected.

---

## 8. CSS Design Tokens (CSS Custom Properties)

```tsx
className="bg-[var(--canvas)]"          // instead of bg-gray-50
className="text-[var(--graphite)]"      // instead of text-gray-900
className="border-[var(--line)]"        // instead of border-gray-200
className="text-[var(--evergreen)]"     // the brand green
```

**What they are**: CSS variables defined in `:root { --canvas: #F3F5F4; ... }` in `index.css`. They act as an **indirection layer** between your code and the actual colour hex values.

**Why use them instead of Tailwind's built-in colors**:
1. **Consistency** — every component in Evalune uses the same semantic names. `--evergreen` means "brand primary" everywhere.
2. **Dark mode** — changing the `.dark` class on `<html>` swaps all colours at once. Your component code doesn't change.
3. **Design system** — the Figma prototype and the code use identical token names, so translating designs is trivial.

**Tailwind's `[var(--name)]` syntax**: The square brackets are Tailwind's "arbitrary value" escape hatch. `bg-[var(--canvas)]` compiles to `background-color: var(--canvas)`. Once you set up the `@theme inline` block in your CSS, you can use shorter names like `bg-canvas`.

---

## 9. Inline `style` vs. `className`

```tsx
style={{ width: size, height: size, fontSize: size * 0.42 }}   // Avatar
style={{ fontVariantNumeric: 'tabular-nums' }}                  // Numbers
style={{ animation: 'ev-slide 200ms ease-out' }}                // Drawer
```

**When to use `style`**: For **dynamic values** that depend on props (like `size`), or CSS properties that Tailwind doesn't have utilities for (`font-variant-numeric`, `animation` with custom keyframes).

**When to use `className`**: For everything else. Tailwind classes are compiled, cached, and smaller than inline styles.

---

## 10. The Drawer — Overlay Pattern

```tsx
<div className="fixed inset-0 z-50 flex justify-end">  {/* covers entire viewport */}
  <div className="absolute inset-0 bg-black/25" onClick={() => setDrawerId(null)} />  {/* backdrop */}
  <aside className="relative ... max-w-md ...">  {/* drawer panel */}
```

**How it works**:
1. `fixed inset-0` — the container covers the entire screen, positioned relative to the viewport (not the page scroll).
2. `z-50` — sits above all other content.
3. `flex justify-end` — pushes the drawer panel to the right edge.
4. The backdrop div (`bg-black/25`) catches clicks to close the drawer.
5. The `<aside>` is the actual panel with content, constrained to `max-w-md` (448px).

**`relative` on the aside**: This makes it stack above the `absolute` backdrop in the painting order.

---

## 11. `as const` — TypeScript Tuple Assertion

```tsx
{(
  [
    ['Role', drawerUser.role],
    ['Provider', drawerUser.provider],
  ] as const
).map(([label, value]) => ...)}
```

**Without `as const`**: TypeScript infers the type as `string[][]` — it doesn't know each inner array always has exactly 2 elements.

**With `as const`**: TypeScript infers `readonly ["Role", string]` etc., so destructuring `([label, value])` is type-safe.

---

## 12. `Array.prototype.filter` vs. `Array.prototype.find`

```tsx
// filter: returns ALL matches (zero or more) → used for the users table
const filtered = users.filter(u => u.role === roleFilter)

// find: returns the FIRST match (or undefined) → used for the drawer
const drawerUser = users.find(u => u.id === drawerId)
```

---

## Summary: Data Flow

```
User types / clicks
       ↓
  useState setter fires
       ↓
  React re-renders component
       ↓
  useMemo recomputes filtered (only if deps changed)
       ↓
  Derived values recalculate (totalPages, rows, etc.)
       ↓
  JSX re-renders with new data
```

> [!TIP]
> Read the file top-to-bottom: Types → Mock data → Tiny components → State → Derived data → Helpers → JSX. This structure makes it easy to find what you need.
