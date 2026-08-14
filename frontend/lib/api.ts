/** Carries the HTTP status so callers can tell a 402 paywall from a 500. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// In the browser, use a relative path so the request goes to the Next.js server
// and is proxied to the backend via the /api/* rewrite in next.config.ts —
// same-origin, so cookies are sent automatically.
// In SSR / Node there is no origin, so NEXT_PUBLIC_API_URL points at the backend host.
const API_BASE = typeof window !== 'undefined' ? '' : (process.env.NEXT_PUBLIC_API_URL ?? '');

export async function apiFetch<T = unknown>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  // Don't set Content-Type for FormData — the browser sets it with the multipart boundary.
  const isFormData = options?.body instanceof FormData;
  // Identity is one header, read from localStorage. Server-side there is no
  // localStorage and no user — SSR renders the signed-out view and the client
  // refetches, which is correct rather than a limitation.
  const userId = typeof window === 'undefined' ? null : localStorage.getItem('tryfit.userId');
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(userId ? { 'x-tryfit-user': userId } : {}),
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new ApiError(
      (json as { message?: string }).message ?? `Request failed: ${res.status}`,
      res.status,
    );
  }
  const json = await res.json();
  return (json.data ?? json) as T;
}
