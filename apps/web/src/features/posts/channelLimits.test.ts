import { expect, it } from 'vitest'
import { networks } from '../site/links'
import { measure } from './channelLimits'

it.each(networks)(
  'counts up to and beyond the %s preview budget',
  (channel) => {
    const { limit } = measure(channel, '', '')
    expect(measure(channel, 'a'.repeat(limit), '').count).toBe(limit)
    expect(measure(channel, 'a'.repeat(limit + 1), '').count).toBe(limit + 1)
  },
)
it('distinguishes inline links and separately attached links', () => {
  expect(measure('Facebook', '🌱', 'https://example.org').count).toBe(1)
  expect(measure('LinkedIn', 'Hi', 'https://example.org').count).toBe(22)
  expect(measure('X', '你好👩‍💻', 'https://example.org').count).toBe(30)
  expect(measure('X', 'e\u0301 https://example.org/path', '').count).toBe(25)
})
