// Persistence + validation for a user-configurable backend server URL.
//
// The web client normally resolves its backend from the build-time `VITE_API_URL`
// env var (see client/web/src/apiBase.ts). This module lets a user override that
// at runtime from the settings UI and have the choice survive reloads.
//
// The stored value is applied on boot in client/web/src/apiBase.ts BEFORE
// runtimeConfig reads `window.__OPENCHAMBER_API_BASE_URL__`, and applied live via
// `switchRuntimeEndpoint` when changed from the settings page.
//
// Keep BACKEND_URL_OVERRIDE_STORAGE_KEY in sync with the literal used in
// client/web/src/apiBase.ts (that module intentionally has no imports so it can
// run first).

export const BACKEND_URL_OVERRIDE_STORAGE_KEY = 'openchamber:backend-url-override';

export type BackendUrlValidation =
  | { ok: true; url: string }
  | { ok: false; error: string };

/**
 * Normalize and validate a user-entered backend URL.
 * - Requires an http/https origin.
 * - Strips trailing slashes so URL joining stays predictable.
 */
export function validateBackendUrl(raw: string): BackendUrlValidation {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a backend URL, e.g. https://your-backend.example.com' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'That is not a valid URL. Include the scheme, e.g. https://host:port' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Backend URL must start with http:// or https://' };
  }

  // Drop query/hash and any trailing slash on the path.
  parsed.hash = '';
  parsed.search = '';
  const normalized = parsed.toString().replace(/\/+$/, '');
  return { ok: true, url: normalized };
}

export function readBackendUrlOverride(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  try {
    return window.localStorage.getItem(BACKEND_URL_OVERRIDE_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function writeBackendUrlOverride(url: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(BACKEND_URL_OVERRIDE_STORAGE_KEY, url);
  } catch {
    // Storage may be unavailable (private mode, quota). The in-memory runtime
    // switch still applies for the current session.
  }
}

export function clearBackendUrlOverride(): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.removeItem(BACKEND_URL_OVERRIDE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
