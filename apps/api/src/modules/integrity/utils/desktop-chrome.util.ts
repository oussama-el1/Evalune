import type { IncomingHttpHeaders } from 'node:http'

const NOT_DESKTOP_CHROME = /Mobile|Android|Edg\/|OPR\/|SamsungBrowser\/|YaBrowser\//

/** Same rule as the lobby page: desktop Google Chrome, read from the request headers. */
export function isDesktopChrome(headers: IncomingHttpHeaders): boolean {
  const brands = headerText(headers['sec-ch-ua'])
  if (brands)
    return brands.includes('"Google Chrome"') && headerText(headers['sec-ch-ua-mobile']) !== '?1'

  const userAgent = headerText(headers['user-agent'])
  return /Chrome\/\d+/.test(userAgent) && !NOT_DESKTOP_CHROME.test(userAgent)
}

function headerText(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join(',') : value ?? ''
}
