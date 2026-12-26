export async function isReady(signal: AbortSignal): Promise<boolean> {
  try {
    const response = await fetch('/api/health/ready', {
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      cache: 'no-store',
    })
    return response.ok && (await response.json()).status === 'ready'
  } catch {
    return false
  }
}
