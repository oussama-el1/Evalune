import { Panel } from '@evalune/ui'
import { useTheme, type Theme, type ThemePreference } from '@/lib/theme'

interface PreviewColors {
  canvas: string
  surface: string
  line: string
  text: string
  faint: string
  accent: string
}

/* Fixed colors on purpose: each preview shows its own theme, whatever theme is on now. */
const PREVIEW: Record<Theme, PreviewColors> = {
  light: { canvas: '#F3F5F4', surface: '#FFFFFF', line: '#D9DEDB', text: '#3A4240', faint: '#D9DEDB', accent: '#123F36' },
  dark: { canvas: '#131917', surface: '#1A211F', line: '#2D3633', text: '#C4CECA', faint: '#2D3633', accent: '#7CC4AD' },
}

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Match device' },
]

/** A small drawing of a page: sidebar, a card with two text lines and a button. */
function MiniPage({ colors }: { colors: PreviewColors }) {
  return (
    <div className="flex h-full w-full gap-1.5 p-1.5" style={{ background: colors.canvas }}>
      <div className="w-5 shrink-0 space-y-1 rounded-sm pt-1.5" style={{ background: colors.surface }}>
        <div className="mx-1 h-1 rounded-full" style={{ background: colors.accent }} />
        <div className="mx-1 h-1 rounded-full" style={{ background: colors.faint }} />
        <div className="mx-1 h-1 rounded-full" style={{ background: colors.faint }} />
      </div>
      <div className="flex-1 space-y-1.5 rounded-sm border p-1.5" style={{ background: colors.surface, borderColor: colors.line }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: colors.text }} />
        <div className="h-1 w-1/2 rounded-full" style={{ background: colors.faint }} />
        <div className="h-2.5 w-8 rounded-sm" style={{ background: colors.accent }} />
      </div>
    </div>
  )
}

function ThemePreview({ value }: { value: ThemePreference }) {
  if (value !== 'system') return <MiniPage colors={PREVIEW[value]} />
  return (
    <div className="relative h-full w-full">
      <MiniPage colors={PREVIEW.light} />
      <div className="absolute inset-0 [clip-path:polygon(55%_0,100%_0,100%_100%,45%_100%)]">
        <MiniPage colors={PREVIEW.dark} />
      </div>
    </div>
  )
}

/** Settings: light, dark, or the device's own setting. Saved in this browser. */
export function AppearancePanel() {
  const { preference, theme, setPreference } = useTheme()

  return (
    <Panel title="Appearance">
      <fieldset>
        <legend className="mb-4 text-[14px] text-muted">
          Choose how your Evalune workspace looks in this browser. Public pages, such as sign-in, stay light.
        </legend>
        <div className="grid grid-cols-3 gap-3 sm:max-w-[480px]">
          {OPTIONS.map((option) => (
            <label
              key={option.value}
              className="group cursor-pointer rounded-lg border border-line-strong bg-surface p-1.5 transition-colors hover:border-ink-2/50 has-checked:border-ever has-checked:shadow-[0_0_0_1px_var(--evergreen)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--ring)]"
            >
              <input
                type="radio"
                name="theme"
                value={option.value}
                checked={preference === option.value}
                onChange={() => setPreference(option.value)}
                aria-label={option.label}
                aria-describedby={option.value === 'system' ? 'theme-device-now' : undefined}
                className="sr-only"
              />
              <span aria-hidden="true" className="block h-16 overflow-hidden rounded-md border border-line">
                <ThemePreview value={option.value} />
              </span>
              <span className="mt-2 flex items-center justify-between gap-1 px-1 pb-0.5">
                <span className="text-[14px] font-medium text-ink">{option.label}</span>
                <span aria-hidden="true" className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line-strong group-has-checked:border-ever group-has-checked:bg-ever">
                  <span className="hidden h-1.5 w-1.5 rounded-full bg-on-ever group-has-checked:block" />
                </span>
              </span>
              {option.value === 'system' && (
                <span id="theme-device-now" className="block px-1 text-meta text-muted">Now {theme}</span>
              )}
            </label>
          ))}
        </div>
      </fieldset>
    </Panel>
  )
}
