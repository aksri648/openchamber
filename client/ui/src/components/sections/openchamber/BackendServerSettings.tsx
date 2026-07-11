import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  clearBackendUrlOverride,
  readBackendUrlOverride,
  validateBackendUrl,
  writeBackendUrlOverride,
} from '@/lib/backendUrlOverride';
import { getRuntimeApiBaseUrl } from '@/lib/runtime-switch';

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'ok'; detail: string }
  | { status: 'error'; detail: string };

/**
 * Lets a browser/PWA user point the client at any backend server by URL, without
 * a rebuild. The value is validated, persisted to localStorage, and applied on
 * the next boot (see client/web/src/apiBase.ts). Reloading re-bootstraps the app
 * cleanly against the new backend.
 *
 * Not shown on Desktop, where "Remote Instances" manages connections instead.
 */
export const BackendServerSettings: React.FC = () => {
  const activeUrl = React.useMemo(() => getRuntimeApiBaseUrl(), []);
  const [value, setValue] = React.useState(() => readBackendUrlOverride() || activeUrl);
  const [error, setError] = React.useState<string | null>(null);
  const [test, setTest] = React.useState<TestState>({ status: 'idle' });

  const hasOverride = React.useMemo(() => readBackendUrlOverride().length > 0, []);

  const applyAndReload = React.useCallback(() => {
    const result = validateBackendUrl(value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    writeBackendUrlOverride(result.url);
    // A full reload re-runs the boot sequence (apiBase -> runtimeConfig) so every
    // store, socket, and API client is wired against the new backend from scratch.
    window.location.reload();
  }, [value]);

  const resetToDefault = React.useCallback(() => {
    clearBackendUrlOverride();
    setError(null);
    window.location.reload();
  }, []);

  const testConnection = React.useCallback(async () => {
    const result = validateBackendUrl(value);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setTest({ status: 'testing' });
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 8000);
      const response = await fetch(`${result.url}/health`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      window.clearTimeout(timeout);
      if (response.ok) {
        setTest({ status: 'ok', detail: `Reachable (HTTP ${response.status}).` });
      } else {
        setTest({ status: 'error', detail: `Server responded with HTTP ${response.status}.` });
      }
    } catch {
      setTest({
        status: 'error',
        detail: 'Could not reach the server. Check the URL, that it is running, and its CORS settings.',
      });
    }
  }, [value]);

  return (
    <div className="mb-8">
      <div className="mb-1 px-1">
        <h3 className="typography-ui-header font-medium text-foreground">Backend server</h3>
        <p className="typography-micro text-muted-foreground/70">
          The URL this client sends all API, auth, and realtime traffic to. Leave empty to use
          this site&apos;s default backend.
        </p>
      </div>

      <section className="px-2 pb-2 pt-0 space-y-2">
        <div className="py-1.5">
          <span className="typography-micro text-muted-foreground/70">
            Current backend:{' '}
            <span className="font-mono text-foreground">{activeUrl || 'same origin (default)'}</span>
          </span>
        </div>

        <div
          data-settings-item="backend.server-url"
          className="flex flex-col gap-2 py-1.5 sm:flex-row sm:items-center sm:gap-3"
        >
          <div className="flex min-w-0 flex-col shrink-0">
            <span className="typography-ui-label text-foreground">Backend URL</span>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Input
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
                setTest({ status: 'idle' });
              }}
              placeholder="https://your-backend.example.com"
              aria-invalid={error ? true : undefined}
              className="h-7 min-w-0 flex-1 font-mono text-xs"
            />
          </div>
        </div>

        {error && (
          <div className="py-0.5">
            <span className="typography-micro text-[var(--status-error)]">{error}</span>
          </div>
        )}

        {test.status === 'ok' && (
          <div className="py-0.5">
            <span className="typography-micro text-[var(--status-success,#66800B)]">{test.detail}</span>
          </div>
        )}
        {test.status === 'error' && (
          <div className="py-0.5">
            <span className="typography-micro text-[var(--status-error)]">{test.detail}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 py-1.5">
          <Button type="button" size="xs" onClick={applyAndReload} className="!font-normal">
            Save &amp; reload
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={testConnection}
            disabled={test.status === 'testing'}
          >
            {test.status === 'testing' ? 'Testing…' : 'Test connection'}
          </Button>
          {hasOverride && (
            <Button type="button" size="xs" variant="outline" onClick={resetToDefault}>
              Reset to default
            </Button>
          )}
        </div>

        <div className="py-1.5">
          <div className="typography-micro text-muted-foreground/70">
            Applying reloads the app so it reconnects to the new backend. If the server is
            password-protected or on a different origin, make sure its{' '}
            <span className="font-mono">OPENCHAMBER_CLIENT_URL</span> / CORS allow-list includes
            this site.
          </div>
        </div>
      </section>
    </div>
  );
};
