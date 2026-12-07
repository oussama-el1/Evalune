import type { IncomingHttpHeaders } from 'node:http'

const NOT_DESKTOP_CHROME = /Mobile|Android|Edg\/|OPR\/|SamsungBrowser\/|YaBrowser\//

export function isDesktopChrome(headers: IncomingHttpHeaders): boolean
{
  const userAgent = headerText(headers['user-agent'])

  if (headerText(headers['sec-ch-ua-mobile']) === '?1' || NOT_DESKTOP_CHROME.test(userAgent))
    return false

  const brands = headerText(headers['sec-ch-ua'])

  if (brands)
    return brands.includes('"Google Chrome"') || brands.includes('"Chromium"')

  return /\b(?:Chrome|Chromium)\/\d+/.test(userAgent)
}

function headerText(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join(',') : value ?? ''
}
