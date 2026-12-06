import type { IncomingHttpHeaders } from 'node:http'

const MOBILE_BROWSER = /Mobile|Android|iPhone|iPad|iPod/i // the i flag makes the regex case-insensitive

/** Same rule as the lobby page: desktop Google Chrome, read from the request headers. */
export function isDesktopChromium(headers: IncomingHttpHeaders): boolean
{
    const brands = headerText(headers['sec-ch-ua'])
    const mobile = headerText(headers['sec-ch-ua-mobile'])
    const userAgent = headerText(headers['user-agent'])

    if (mobile === '?1' || MOBILE_BROWSER.test(userAgent)) // sec-ch-ua-mobile is set to ?1 for mobile browsers, and the user-agent string contains Mobile or Android for mobile browsers
        return false

    if (brands)
        return /(?:^|,)\s*"Chromium"\s*;/.test(brands) // sec-ch-ua contains "Chromium" for desktop Chromium browsers, but not for mobile browsers

    return /(?:Chrome|Chromium)\/\d+/.test(userAgent)
}

function headerText(value: string | string[] | undefined): string
{
    return Array.isArray(value) ? value.join(',') : value ?? ''
}