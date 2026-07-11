# OpenChamber

Run [OpenCode](https://opencode.ai) in your browser. OpenChamber is a web/PWA and Android
front‑end plus a standalone backend server that orchestrates OpenCode coding sessions —
each session can run inside its own isolated [Daytona](https://www.daytona.io/) sandbox.

This repository contains **two independent projects** that talk to each other over HTTP +
WebSocket:

| Folder | Package | What it is |
|--------|---------|------------|
| [`client/`](client) | `openchamber-client` | Web/PWA front‑end, shared React UI, and the Android app. |
| [`backend/`](backend) | `@openchamber/backend` | API‑only Express server that runs/proxies OpenCode and manages Daytona sandboxes. |

The client is a pure front‑end; it points at a backend URL and routes all API, auth, and
realtime traffic there. The backend serves **no** UI assets — it is an HTTP + WebSocket API.

## Architecture

```
┌────────────────────────┐         HTTP + WebSocket / SSE        ┌──────────────────────────┐
│  client/                │  ───────────────────────────────►    │  backend/                 │
│  • web (Vite + React 19)│                                       │  • Express 5 API server   │
│  • ui  (shared library) │  ◄───────────────────────────────    │  • WebSocket + SSE proxy  │
│  • mobile (Capacitor)   │        auth, chat, files, git,        │  • OpenCode orchestration │
│                         │        terminal, notifications        │  • Daytona sandbox mgmt   │
└────────────────────────┘                                       └────────────┬─────────────┘
                                                                               │ provisions
                                                                               ▼
                                                                  ┌──────────────────────────┐
                                                                  │  Daytona sandbox          │
                                                                  │  running OpenCode         │
                                                                  └──────────────────────────┘
```

Each chat session provisions an isolated Daytona sandbox with OpenCode running inside. The
backend proxies the client's traffic to that sandbox and tears it down on an explicit exit
command or after a period of inactivity (default 10 minutes).

## Requirements

- **Node.js 22+** (both projects)
- **[Bun](https://bun.sh) 1.3+** for the client workspaces
- **[OpenCode CLI](https://opencode.ai)** installed for local single‑machine use
- A **Daytona API key** if you want per‑session sandbox orchestration
- **JDK 21 + Android SDK (platform/build‑tools 35)** only if building the Android app

## Repository layout

```
openchamber/
├── client/                 # Front-end (Bun workspaces: web, ui, mobile)
│   ├── web/                # Vite + React 19 web app / PWA (build target)
│   ├── ui/                 # Shared React component + logic library
│   ├── mobile/             # Capacitor Android shell (reuses the web build)
│   ├── patches/            # patch-package overrides
│   └── package.json        # Workspace root, scripts, shared deps
└── backend/                # Standalone API server
    ├── server/             # Express app, routes, orchestration
    │   ├── index.js        # Server entrypoint
    │   └── lib/            # Feature modules (opencode, daytona, git, github,
    │                       #   notifications, terminal, relay, tunnels, auth, …)
    ├── bin/                # CLI entrypoint (`openchamber serve`, tunnels, …)
    ├── public/             # Static icons / PWA manifest assets
    ├── Dockerfile          # Container build
    └── render.yaml         # Render deployment blueprint
```

## Client

The client is a Bun workspace with three packages:

- **`web`** — the Vite + React 19 application, built as a PWA. This is the build/deploy target.
- **`ui`** — a shared library of React components, hooks, stores (Zustand), and the sync
  engine used by both the web and mobile surfaces.
- **`mobile`** — a Capacitor shell that reuses the web build to produce a native Android app.

### Develop

```bash
cd client
bun install
bun run dev            # watch-build the web app
```

By default the Vite dev server proxies `/api`, `/auth`, and `/health` to
`http://127.0.0.1:3001`, so run the backend alongside it (see below). To point the client at
a remote backend instead, set `VITE_API_URL` (see [`client/.env.example`](client/.env.example)).

### Build

```bash
cd client
bun run build          # production web build
bun run type-check     # type-check all workspaces
bun run lint           # lint all workspaces
```

### Android (Capacitor)

```bash
cd client
bun run mobile:build           # build web + prepare mobile assets
bun run mobile:sync            # cap sync
bun run mobile:build:android:debug
bun run mobile:open:android    # open in Android Studio
```

See [`client/mobile/README.md`](client/mobile/README.md) for JDK/SDK setup and troubleshooting.

## Backend

A standalone Express 5 server that orchestrates OpenCode sessions and, optionally, Daytona
sandboxes. It exposes an HTTP + WebSocket API and does **not** serve frontend assets.

### Develop

```bash
cd backend
bun install                                  # or npm install
OPENCHAMBER_UI_PASSWORD=dev npm start         # http://127.0.0.1:3000
```

Or run directly with an explicit host/port:

```bash
node server/index.js --host 0.0.0.0 --port 3001
```

Other useful scripts:

```bash
npm run dev            # run on OPENCHAMBER_PORT (default 3001)
npm run dev:watch      # nodemon watch mode
npm test               # vitest
npm run lint           # eslint
```

### Configuration

Copy [`backend/.env.example`](backend/.env.example) and fill in the values. Key variables:

| Variable | Notes |
|----------|-------|
| `OPENCHAMBER_HOST` | Bind host. Use `0.0.0.0` on a PaaS/remote host. |
| `PORT` / `OPENCHAMBER_PORT` | Listen port (`PORT` is injected by many platforms). |
| `OPENCHAMBER_UI_PASSWORD` | **Required** when exposed publicly — the server refuses to run unauthenticated on a network host. |
| `OPENCHAMBER_CLIENT_URL` | Public URL of the deployed client, for CORS allow‑listing. |
| `OPENCHAMBER_API_ONLY` | `1` to run without serving any frontend assets. |
| `DAYTONA_API_KEY` | Enables per‑session Daytona sandbox orchestration. |
| `DAYTONA_API_URL` | Default `https://app.daytona.io`. |
| `DAYTONA_SANDBOX_IMAGE` | Sandbox image with OpenCode pre‑installed. |
| `DAYTONA_SANDBOX_TIMEOUT_MS` | Inactivity timeout (default `600000` = 10 min). |
| `DAYTONA_OPENCODE_PORT` | OpenCode port inside the sandbox (default `4096`). |

> **Security:** the API is a network‑exposed service. When binding to `0.0.0.0` or deploying
> publicly, always set `OPENCHAMBER_UI_PASSWORD` (and configure `OPENCHAMBER_CLIENT_URL` for
> CORS). The server intentionally refuses to expose an unauthenticated instance to the network.

### Deploy

- **Render** — point Render at the repo with root directory `backend/`; it picks up
  [`backend/render.yaml`](backend/render.yaml). Build: `npm install`, Start:
  `node server/index.js --host 0.0.0.0`, Health check: `/health`.
- **Docker** — use [`backend/Dockerfile`](backend/Dockerfile).

See [`backend/README.md`](backend/README.md) for more detail.

## Running the full stack locally

```bash
# terminal 1 — backend
cd backend && bun install && OPENCHAMBER_UI_PASSWORD=dev node server/index.js --port 3001

# terminal 2 — client
cd client && bun install && bun run dev
```

The client dev server proxies API/auth/realtime traffic to the backend on port 3001.

## License

MIT.
