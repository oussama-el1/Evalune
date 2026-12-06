/** First focusable element of every layout: lets keyboard users jump past the menus to the content. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-[14px] focus:font-medium focus:text-ink focus:shadow"
    >
      Skip to main content
    </a>
  )
}
