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

/**
 * Shared secret the deployed server requires (its API_TOKEN). Unset for a local server.
 * Single-user stopgap until real accounts — it's baked into the app build.
 */
const API_TOKEN = process.env.EXPO_PUBLIC_API_TOKEN;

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
        ...(API_TOKEN ? { Authorization: `Bearer ${API_TOKEN}` } : {}),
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
    if (error.status >= 500) return 'Something went wrong on the server. Try again in a moment.';
    const fieldErrors = (error.body as { errors?: { message?: string }[] } | undefined)?.errors
      ?.map((e) => e.message)
      .filter(Boolean);
    return fieldErrors?.length ? `${error.detail}: ${fieldErrors.join(', ')}` : error.detail;
  }
  if (isNetworkError(error)) {
    return `Couldn't reach the server at ${API_BASE_URL}. Check that it's running and your phone is on the same Wi-Fi.`;
  }
  return error instanceof Error ? error.message : String(error);
}

/** React Native's fetch rejects with this TypeError when no connection could be made. */
function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError && /network request failed/i.test(error.message);
}
