// Points the client at a remote backend (e.g. the backend's public Render URL).
//
// The runtime reads `window.__OPENCHAMBER_API_BASE_URL__` to route all `/api`,
// `/auth`, `/health`, and realtime (WebSocket/SSE) traffic. We set it from,
// in order of precedence:
//   1. An already-injected value (e.g. OpenChamber Desktop / relay) — never
//      overridden here.
//   2. A user override saved from the settings UI (localStorage) — lets a user
//      point the browser client at any backend without a rebuild.
//   3. The build-time `VITE_API_URL` env var — the deployed default.
//
// When none is set (e.g. local dev), the value stays empty and the app falls
// back to same-origin requests (handled by the Vite dev proxy).
//
// This module has no imports and MUST be imported before `runtimeConfig` so the
// global is in place before `createConfiguredWebAPIs()` reads it. Keep this
// storage key in sync with `BACKEND_URL_OVERRIDE_STORAGE_KEY` in
// `@openchamber/ui/lib/backendUrlOverride`.
const BACKEND_URL_OVERRIDE_STORAGE_KEY = 'openchamber:backend-url-override';

const readUserBackendUrlOverride = (): string => {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(BACKEND_URL_OVERRIDE_STORAGE_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
};

const rawApiUrl = import.meta.env.VITE_API_URL;
const envApiUrl = typeof rawApiUrl === 'string' ? rawApiUrl.trim() : '';
const resolvedApiUrl = readUserBackendUrlOverride() || envApiUrl;

if (typeof window !== 'undefined' && resolvedApiUrl) {
  if (!window.__OPENCHAMBER_API_BASE_URL__) {
    // Strip any trailing slash so URL joining stays predictable.
    window.__OPENCHAMBER_API_BASE_URL__ = resolvedApiUrl.replace(/\/+$/, '');
  }
}

export {};
