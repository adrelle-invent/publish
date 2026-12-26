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

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function api<T>(
  user: import('firebase/auth').User,
  path: string,
  signal: AbortSignal,
  method = 'GET',
  data?: unknown,
): Promise<T> {
  const token = await user.getIdToken()
  const multipart = data instanceof FormData
  const response = await fetch('/api/v1/' + path, {
    method,
    cache: 'no-store',
    signal: AbortSignal.any([
      signal,
      AbortSignal.timeout(path.endsWith('/publish') ? 90000 : 20000),
    ]),
    headers: {
      Authorization: 'Bearer ' + token,
      ...(data && !multipart ? { 'Content-Type': 'application/json' } : {}),
    },
    body: multipart ? data : data ? JSON.stringify(data) : undefined,
  })
  if (!response.ok)
    throw new ApiError(
      response.status,
      response.status === 401
        ? 'Sign out and sign in again.'
        : 'Cannot reach your workspace. Try again.',
    )
  if (response.status === 204) return undefined as T
  if (response.headers.get('content-type')?.startsWith('image/'))
    return (await response.blob()) as T
  return response.json()
}
