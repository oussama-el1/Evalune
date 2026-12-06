import { TITLE_MAX } from '../notifications/notifications.service'

const CUT_EMOJI = /[\uD800-\uDBFF]$/

export function notificationTitle(text: string): string {
  if (text.length <= TITLE_MAX) return text

  const start = text.slice(0, TITLE_MAX - 1).replace(CUT_EMOJI, '')
  return `${start}…`
}
