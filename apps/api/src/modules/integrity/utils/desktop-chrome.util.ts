import type { IncomingHttpHeaders } from 'node:http'

const NOT_DESKTOP_CHROME = /Mobile|Android|Edg\/|OPR\/|SamsungBrowser\/|YaBrowser\//

/** Same rule as the lobby page: desktop Google Chrome, read from the request headers. */
export function isDesktopChrome(headers: IncomingHttpHeaders): boolean
{
  const brands = headerText(headers['sec-ch-ua']) // Example: '"Google Chrome";v="120", "Not)A;Brand";v="24", "Chromium";v="120"'
  if (brands)
    return brands.includes('"Google Chrome"') && headerText(headers['sec-ch-ua-mobile']) !== '?1' // sec-ch-ua-mobile is "?1" for mobile devices, "?0" for desktop

  const userAgent = headerText(headers['user-agent']) // Example: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/
  return /Chrome\/\d+/.test(userAgent) && !NOT_DESKTOP_CHROME.test(userAgent)
}

function headerText(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value.join(',') : value ?? ''
}
