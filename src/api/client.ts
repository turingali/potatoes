import Constants from 'expo-constants';

/**
 * Where the Go backend lives.
 * 1. EXPO_PUBLIC_API_URL if set (e.g. in .env.local).
 * 2. In development: same machine as the Expo dev server, port 8090 — works on a real phone on the same Wi-Fi.
 * 3. Fallback: localhost.
 */
function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host) return `http://${host}:8090`;

  return 'http://localhost:8090';
}

export const API_BASE_URL = resolveBaseUrl();

// The signed-in user's session token, set by the session provider (src/lib/session.tsx).
let sessionToken: string | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSessionToken(token: string | null) {
  sessionToken = token;
}

/** Called when the server rejects the session (expired or signed out elsewhere). */
export function setOnSessionExpired(handler: (() => void) | null) {
  onSessionExpired = handler;
}

/** Error thrown for non-2xx responses. `detail` is huma's human-readable message. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public detail: string,
    public body: unknown,
  ) {
    super(detail);
    this.name = 'ApiError';
  }
}

/** Fetch wrapper used by every orval-generated hook. */
export async function customFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const fullUrl = `${API_BASE_URL}${url}`;
  try {
    const res = await fetch(fullUrl, {
      ...options,
      headers: {
        Accept: 'application/json',
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        ...options.headers,
      },
    });

    const text = await res.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      // Not JSON (e.g. a plain "404 page not found" from an older server build).
      body = text;
    }

    if (res.status === 401 && sessionToken) onSessionExpired?.();

    if (!res.ok) {
      const detail =
        (body as { detail?: string } | undefined)?.detail ??
        (res.status === 404
          ? 'The server doesn’t have this feature yet. Restart the Go server to pick up the latest code.'
          : `Request failed (${res.status})`);
      throw new ApiError(res.status, detail, body);
    }
    if (typeof body === 'string') {
      throw new ApiError(res.status, 'The server sent an unexpected response.', body);
    }
    return body as T;
  } catch (error) {
    // Shows up in the terminal running `expo start`.
    if (__DEV__) console.warn(`[api] ${options.method ?? 'GET'} ${fullUrl} failed:`, error);
    throw error;
  }
}

/** Turn any request error into a short message a person can act on. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    // 503s are deliberate ("not set up yet") and say why; other 5xx are bugs or outages.
    if (error.status === 503 && error.detail) return error.detail;
    if (error.status >= 500) return 'Something went wrong on the server. Try again in a moment.';
    const fieldErrors = (error.body as { errors?: { message?: string }[] } | undefined)?.errors
      ?.map((e) => e.message)
      .filter(Boolean);
    return fieldErrors?.length ? `${error.detail}: ${fieldErrors.join(', ')}` : error.detail;
  }
  if (isNetworkError(error)) {
    if (!__DEV__) return 'Couldn’t connect. Check your internet and try again.';
    return `Couldn't reach the server at ${API_BASE_URL}. Check that it's running and your phone is on the same Wi-Fi.`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Expo's fetch, React Native's and the browser's each say it their own way when no connection could be made. */
function isNetworkError(error: unknown): boolean {
  return error instanceof Error && /^fetch failed:|network request failed|^failed to fetch/i.test(error.message);
}
