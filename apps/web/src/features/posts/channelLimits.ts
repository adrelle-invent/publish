import type { networks } from '../site/links'

export type Channel = (typeof networks)[number]

// Editorial preview budgets, not provider-side validation. Facebook matches
// our Draft schema. See https://support.buffer.com/en-us/articles/character-limits-for-each-social-network-mNDqsEV9Nf
export const formats = {
  Facebook: { limit: 60000, label: 'Page post' },
  Instagram: { limit: 2200, label: 'Feed caption' },
  LinkedIn: { limit: 3000, label: 'Feed post' },
  X: { limit: 280, label: 'Standard post' },
  TikTok: { limit: 2200, label: 'Video caption' },
  Pinterest: { limit: 500, label: 'Pin description' },
  YouTube: { limit: 5000, label: 'Video description' },
} satisfies Record<Channel, { limit: number; label: string }>

// Approximate standard X weighting for text, emoji clusters and HTTP links.
// https://docs.x.com/fundamentals/counting-characters
const segments = new Intl.Segmenter('en', { granularity: 'grapheme' })
function xLength(text: string) {
  let total = 0
  for (const part of text.normalize('NFC').split(/(https?:\/\/\S+)/iu)) {
    if (/^https?:\/\//i.test(part)) {
      total += 23
      continue
    }
    for (const { segment } of segments.segment(part)) {
      if (
        /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(segment)
      ) {
        total += 2
        continue
      }
      for (const c of segment) {
        const n = c.codePointAt(0)!
        total +=
          n <= 4351 ||
          (n >= 8192 && n <= 8205) ||
          (n >= 8208 && n <= 8223) ||
          (n >= 8242 && n <= 8247)
            ? 1
            : 2
      }
    }
  }
  return total
}
export function measure(channel: Channel, text: string, link: string) {
  const inline = ['X', 'LinkedIn', 'YouTube'].includes(channel)
  const content = inline ? [text, link.trim()].filter(Boolean).join('\n') : text
  const count = channel === 'X' ? xLength(content) : Array.from(content).length
  return { ...formats[channel], count }
}
