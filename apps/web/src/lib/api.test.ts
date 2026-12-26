import { afterEach, expect, it, vi } from 'vitest'
import { isReady } from './api'

afterEach(() => { vi.unstubAllGlobals() })

it.each([
  [200, 'ready', true],
  [503, 'unavailable', false],
  [200, 'unexpected', false],
] as const)('handles %i %s', async (status, state, expected) => {
  const fetch = vi.fn().mockResolvedValue(Response.json({status: state}, {status}))
  vi.stubGlobal('fetch', fetch)
  expect(await isReady(new AbortController().signal)).toBe(expected)
  expect(fetch).toHaveBeenCalledWith('/api/health/ready', expect.any(Object))
})

it('handles connection failures', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError()))
  expect(await isReady(new AbortController().signal)).toBe(false)
})
