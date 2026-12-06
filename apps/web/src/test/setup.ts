// Adds DOM matchers such as toBeInTheDocument() and toHaveAttribute() to expect().
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Unmount what each test rendered, so tests never see each other's DOM.
afterEach(() => cleanup())

// jsdom has no layout engine, so scrolling does nothing; <ScrollRestoration /> calls it on navigation.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
