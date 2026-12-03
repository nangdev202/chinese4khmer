import { API_PREFIX, type ApiError, type ApiErrorDetail, type ApiResponse, type PaginatedResponse } from "@grocery/shared";

/** Error thrown for any non-2xx API response, carrying the server's structured error. */
export class ApiRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: ApiErrorDetail[],
  ) {
    super(message);
    this.name = "ApiRequestError";
  }

  /** Field-level validation messages keyed by the first path segment, e.g. `{ name: "Name is required" }`. */
  get fieldErrors(): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const detail of this.details ?? []) {
      const key = detail.path.join(".");
      if (key && !errors[key]) errors[key] = detail.message;
      const first = String(detail.path[0] ?? "");
      if (first && !errors[first]) errors[first] = detail.message;
    }
    return errors;
  }
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiRequestError) {
    if (error.code === "VALIDATION_ERROR" && error.details?.length) return error.details[0]!.message;
    return error.message;
  }
  return "Something went wrong. Please try again.";
}

/** Fired when any request comes back 401, so the app can return to the sign-in screen. */
export const UNAUTHORIZED_EVENT = "gms:unauthorized";

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

type RequestOptions = Omit<RequestInit, "body"> & { body?: unknown; query?: QueryParams };

function buildUrl(path: string, query?: QueryParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const search = params.toString();
  return `${API_PREFIX}${path}${search ? `?${search}` : ""}`;
}

export async function apiRequest<T>(path: string, { body, query, headers, ...init }: RequestOptions = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...init,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(0, "NETWORK_ERROR", "Cannot reach the server. Check your connection and that the API is running.");
  }

  if (response.status === 204) return undefined as T;

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    const error = (payload as ApiError | null)?.error;
    throw new ApiRequestError(response.status, error?.code ?? "HTTP_ERROR", error?.message ?? `Request failed with status ${response.status}`, error?.details);
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string, query?: QueryParams, signal?: AbortSignal) => apiRequest<T>(path, { method: "GET", query, signal }),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "POST", body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "PUT", body }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: "PATCH", body }),
  delete: (path: string) => apiRequest<void>(path, { method: "DELETE" }),
};

/** Standard REST client for a resource: list (paginated), get, create, update, remove. */
export function resource<T, Input>(path: string) {
  const one = (id: string) => `${path}/${encodeURIComponent(id)}`;
  return {
    list: (query?: QueryParams, signal?: AbortSignal) => api.get<PaginatedResponse<T>>(path, query, signal),
    get: (id: string) => api.get<ApiResponse<T>>(one(id)).then((r) => r.data),
    create: (input: Input) => api.post<ApiResponse<T>>(path, input).then((r) => r.data),
    update: (id: string, input: Partial<Input>) => api.patch<ApiResponse<T>>(one(id), input).then((r) => r.data),
    remove: (id: string) => api.delete(one(id)),
  };
}
