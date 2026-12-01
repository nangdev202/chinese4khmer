export class ApiRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001'

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  // Use import.meta.env for Vite environment variables, or fall back to defaults
  // API_BASE_URL can be set via VITE_API_BASE_URL environment variable
  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
  } catch {
    throw new ApiRequestError('API service is unavailable', 0)
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 502 || response.status === 503) {
      throw new ApiRequestError(body?.error ?? 'API service is unavailable', response.status)
    }
    throw new ApiRequestError(body?.error ?? 'Request failed', response.status)
  }
  return body as T
}
