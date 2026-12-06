/** Inline cid of the embedded logo; MailService attaches the image when the HTML uses it. */
export const LOGO_CID = 'evalune-mark'

/** A piece of a paragraph: plain text, bold text, or a link. */
export type Inline = string | { strong: string } | { label: string; href: string }

export interface EmailContent {
  subject: string
  preheader: string
  heading: string
  paragraphs: Inline[][]
  button?: { label: string; href: string }
  details?: { label: string; value: string }[]
  notes?: string[]
  reason: string
}

export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

const COLORS = {
  canvas: '#F3F5F4',
  surface: '#FFFFFF',
  surface2: '#F8FAF9',
  ink: '#171B1A',
  ink2: '#3A4240',
  muted: '#5E6966',
  line: '#D9DEDB',
  evergreen: '#123F36',
}

const FONT = "'Instrument Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

/** One email in the app's look, as HTML that email apps accept and as plain text with the same content. */
export function renderEmail(content: EmailContent): RenderedEmail {
  return { subject: content.subject, html: renderHtml(content), text: renderText(content) }
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export function strong(text: string): Inline {
  return { strong: text }
}

export function link(label: string, href: string): Inline {
  return { label, href }
}

// ---------- HTML ----------

function renderHtml(content: EmailContent): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0; padding:0; background-color:${COLORS.canvas};">
<div style="display:none; max-height:0; overflow:hidden; opacity:0; color:transparent;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COLORS.canvas};">
<tr><td align="center" style="padding:32px 16px;">
${card(content)}
${footer(content.reason)}
</td></tr>
</table>
</body>
</html>`
}

function card(content: EmailContent): string {
  const body = [
    heading(content.heading),
    ...content.paragraphs.map(paragraph),
    content.details ? details(content.details) : '',
    content.button ? button(content.button) : '',
    ...(content.notes ?? []).map(note),
    content.button ? fallbackLink(content.button.href) : '',
  ].join('\n')

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px; background-color:${COLORS.surface}; border:1px solid ${COLORS.line}; border-radius:12px;">
<tr><td style="padding:20px 32px; border-bottom:1px solid ${COLORS.line};">${logo()}</td></tr>
<tr><td style="padding:32px;">
${body}
</td></tr>
</table>`
}

function logo(): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="cid:${LOGO_CID}" width="28" height="28" alt="" style="display:block; border:0;"></td>
<td style="vertical-align:middle; padding-left:10px; ${text(19, 24, COLORS.ink, 600)} letter-spacing:-0.2px;">Evalune</td>
</tr></table>`
}

function heading(value: string): string {
  return `<h1 style="margin:0 0 16px; ${text(22, 30, COLORS.ink, 600)}">${escapeHtml(value)}</h1>`
}

function paragraph(parts: Inline[]): string {
  return `<p style="margin:0 0 16px; ${text(15, 24, COLORS.ink2)}">${parts.map(inlineHtml).join('')}</p>`
}

function inlineHtml(part: Inline): string {
  if (typeof part === 'string') return escapeHtml(part)
  if ('strong' in part) return `<strong style="color:${COLORS.ink}; font-weight:600;">${escapeHtml(part.strong)}</strong>`
  return `<a href="${escapeHtml(part.href)}" style="color:${COLORS.evergreen}; font-weight:600; text-decoration:underline;">${escapeHtml(part.label)}</a>`
}

function button({ label, href }: { label: string; href: string }): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr>
<td style="border-radius:8px; background-color:${COLORS.evergreen};">
<a href="${escapeHtml(href)}" style="display:inline-block; padding:12px 22px; ${text(15, 20, '#FFFFFF', 600)} text-decoration:none; border-radius:8px;">${escapeHtml(label)}</a>
</td>
</tr></table>`
}

function details(rows: { label: string; value: string }[]): string {
  const lines = rows
    .map(
      (row) => `<tr>
<td style="padding:4px 16px 4px 0; width:84px; vertical-align:top; ${text(13, 20, COLORS.muted)}">${escapeHtml(row.label)}</td>
<td style="padding:4px 0; vertical-align:top; ${text(14, 20, COLORS.ink, 600)}">${escapeHtml(row.value)}</td>
</tr>`,
    )
    .join('\n')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px; background-color:${COLORS.surface2}; border:1px solid ${COLORS.line}; border-radius:8px;">
<tr><td style="padding:12px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${lines}
</table>
</td></tr>
</table>`
}

function note(value: string): string {
  return `<p style="margin:0 0 8px; ${text(13, 20, COLORS.muted)}">${escapeHtml(value)}</p>`
}

function fallbackLink(href: string): string {
  return `<p style="margin:16px 0 0; padding-top:16px; border-top:1px solid ${COLORS.line}; ${text(12, 18, COLORS.muted)}">Button not working? Paste this link into your browser:<br>
<a href="${escapeHtml(href)}" style="color:${COLORS.evergreen}; word-break:break-all;">${escapeHtml(href)}</a></p>`
}

function footer(reason: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:16px 32px 0; ${text(12, 18, COLORS.muted)}">Evalune · Online exams<br>${escapeHtml(reason)}</td></tr>
</table>`
}

function text(size: number, lineHeight: number, color: string, weight = 400): string {
  return `font-family:${FONT}; font-size:${size}px; line-height:${lineHeight}px; font-weight:${weight}; color:${color};`
}

// ---------- plain text ----------

function renderText(content: EmailContent): string {
  const blocks = [
    content.heading,
    ...content.paragraphs.map((parts) => parts.map(inlineText).join('')),
    content.details ? content.details.map((row) => `${row.label}: ${row.value}`).join('\n') : '',
    content.button ? `${content.button.label}: ${content.button.href}` : '',
    (content.notes ?? []).join('\n'),
    `--\nEvalune · Online exams\n${content.reason}`,
  ]
  return blocks.filter(Boolean).join('\n\n')
}

function inlineText(part: Inline): string {
  if (typeof part === 'string') return part
  if ('strong' in part) return part.strong
  return `${part.label} (${part.href})`
}
