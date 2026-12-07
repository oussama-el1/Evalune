import { useLayoutEffect, useRef } from 'react'

interface FitOptions {
  /** Below this height the page scrolls instead, so the area never becomes too small to use. */
  minHeight?: number
  /** 'maxHeight' lets a short area stay short; 'height' always fills the window. */
  property?: 'maxHeight' | 'height'
  /** The narrowest window, in pixels, where the area is fitted. */
  minWidth?: number
}

/**
 * On wide screens, sizes an area so the whole page fits the window and only the area scrolls.
 * Narrow screens keep the area's own CSS sizes.
 */
export function useFitToWindow<T extends HTMLElement>({ minHeight = 200, property = 'maxHeight', minWidth = 1280 }: FitOptions = {}) {
  const ref = useRef<T>(null)

  useLayoutEffect(() => {
    const area = ref.current
    if (!area) return
    const wide = window.matchMedia(`(min-width: ${minWidth}px)`)

    function fit() {
      if (!area) return
      if (!wide.matches) {
        area.style[property] = ''
        return
      }
      const height = area.getBoundingClientRect().height - pageOverflow(area)
      area.style[property] = `${Math.max(minHeight, Math.floor(height))}px`
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(document.body)
    window.addEventListener('resize', fit)
    wide.addEventListener('change', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
      wide.removeEventListener('change', fit)
    }
  }, [minHeight, property, minWidth])

  return ref
}

/** How far the page is taller than the window; negative when it has room to spare. */
function pageOverflow(area: HTMLElement): number {
  const overflow = document.documentElement.scrollHeight - window.innerHeight
  return overflow - unusedSpace(area.closest('main'))
}

/** The empty space at the bottom of <main>, which stretches to fill a short page. */
function unusedSpace(main: HTMLElement | null): number {
  if (!main) return 0
  const children = Array.from(main.children).filter((child) => child.getBoundingClientRect().height > 0)
  if (children.length === 0) return 0
  const contentBottom = Math.max(...children.map((child) => child.getBoundingClientRect().bottom))
  const paddingBottom = parseFloat(getComputedStyle(main).paddingBottom)
  return Math.max(0, main.getBoundingClientRect().bottom - paddingBottom - contentBottom)
}
