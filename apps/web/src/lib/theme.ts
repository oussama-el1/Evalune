import { useLayoutEffect, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
export type ThemePreference = Theme | 'system'

/** Same key and rules as public/theme-boot.js, which applies the theme before the first paint. */
const STORAGE_KEY = 'evalune.theme'
const DARK_QUERY = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()

function readPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked by the browser: follow the device then.
  }
  return 'system'
}

function deviceTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'
}

function savePreference(preference: ThemePreference) {
  try {
    if (preference === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, preference)
  } catch {
    // Not saved, but the change still applies until the page is reloaded.
  }
}

// Holds the choice only when the browser refused to save it.
let unsaved: ThemePreference | null = null

export function setThemePreference(preference: ThemePreference) {
  savePreference(preference)
  unsaved = readPreference() === preference ? null : preference
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  const media = window.matchMedia(DARK_QUERY)
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener()
  }
  listeners.add(listener)
  media.addEventListener('change', listener)
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    media.removeEventListener('change', listener)
    window.removeEventListener('storage', onStorage)
  }
}

function snapshot(): string {
  return `${unsaved ?? readPreference()}:${deviceTheme()}`
}

/** The user's choice (light, dark or follow the device) and the theme it gives right now. */
export function useTheme() {
  const [preference, device] = useSyncExternalStore(subscribe, snapshot).split(':') as [ThemePreference, Theme]
  const theme: Theme = preference === 'system' ? device : preference
  return { preference, theme, setPreference: setThemePreference }
}

/** Puts the user's theme on <html> while the calling layout is shown. */
export function useApplyTheme() {
  const { theme } = useTheme()
  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    return () => root.classList.remove('dark')
  }, [theme])
}

/** Public pages are designed as white paper: they always stay light. */
export function useLightTheme() {
  useLayoutEffect(() => {
    document.documentElement.classList.remove('dark')
  }, [])
}
