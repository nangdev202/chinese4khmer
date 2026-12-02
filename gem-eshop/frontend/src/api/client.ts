import { config } from '../config/env'

export class ApiRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
  }
}

/** True when the API could not be reached or is temporarily down (network error, 502, 503). */
export function isApiUnavailable(error: unknown) {
  return error instanceof ApiRequestError && [0, 502, 503].includes(error.status)
}

/** Absolute URL of an API path, for full-page navigations such as OAuth redirects. */
export function apiUrl(path: string) {
  return `${config.apiBaseUrl}/api${path}`
}

/** JSON request to the API with the session cookie. Throws ApiRequestError with the server's message. */
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(apiUrl(path), {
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
    const fallback = response.status === 502 || response.status === 503 ? 'API service is unavailable' : 'Request failed'
    throw new ApiRequestError(body?.error ?? fallback, response.status)
  }
  return body as T
}

/** JSON body helper for POST/PUT/PATCH requests. */
export function jsonBody(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', data: unknown): RequestInit {
  return { method, body: JSON.stringify(data) }
}
