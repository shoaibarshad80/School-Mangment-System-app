# Tauri + Rust Backend — EduDesk SMS

The app now has a **complete Rust backend** (`src-tauri/`) that replaces the
Node.js/Next.js API for the desktop app — and can even serve the whole app
(frontend + API) as a single headless binary.

Every endpoint returns **byte-identical JSON** to the Next.js route handlers,
so the frontend works unchanged in both modes.

---

## 1. Your questions answered

### Does it work offline AND online?

**Yes — the app is offline-first.** The Rust backend stores everything in a
local SQLite file on the PC. Creating students, teachers, fees, attendance,
results, etc. needs **no internet at all**. The Zustand store syncs to the
local Rust API every 5 seconds over `127.0.0.1` (localhost — never touches
the network).

- **Offline:** everything works. Data is saved to SQLite locally (and
  mirrored to localStorage as a cache).
- **Online:** the app works the same; internet is only needed for optional
  external features (AI assistant, SMS gateway) that call third-party
  services. Core school management never requires a connection.

### Does a school PC need anything installed to run it?

| Platform | End-user requirement |
|---|---|
| **Windows 10/11** | **Nothing.** WebView2 ships with Windows. The installer auto-downloads it only if missing (config: `webviewInstallMode`). No Rust, no Node, no dependencies. |
| **Windows 8.1/old 10** | WebView2 runtime auto-installed by the setup file. |
| **macOS** | Nothing. |
| **Linux** | `libwebkit2gtk-4.1` (one `apt install libwebkit2gtk-4.1-dev` — most desktop distros have it). |

The produced installer (`.exe` / `.msi` / `.dmg` / `.AppImage`) contains the
Rust backend binary + the whole frontend — it's self-contained.

**To BUILD the app you** (the developer) need: Node.js, Rust
(`rustup`), and on Linux the webkit dev package. On Windows, only Rust +
Node (WebView2 SDK comes with the crates automatically).

---

## 2. Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│ BROWSER MODE (web / dev in a normal browser)                       │
│   React → fetch("/api/state") → Next.js route handlers             │
│                                   → better-sqlite3 school-data.db  │
├────────────────────────────────────────────────────────────────────┤
│ DESKTOP MODE (Tauri window)                                        │
│   React → apiFetch("/api/state")                                   │
│         → http://127.0.0.1:3017/api/state                          │
│         → Rust axum server → rusqlite (bundled SQLite)             │
│   One .exe: Tauri window + embedded Rust backend + frontend        │
├────────────────────────────────────────────────────────────────────┤
│ HEADLESS MODE (optional web deployment)                            │
│   cargo run --no-default-features                                  │
│   ONE Rust binary serves the static frontend (out/) AND the API    │
└────────────────────────────────────────────────────────────────────┘
```

### Files added

| File | Purpose |
|---|---|
| `src-tauri/Cargo.toml` | Rust deps; `desktop` feature gates Tauri (headless = `--no-default-features`) |
| `src-tauri/src/api.rs` | axum router — mirrors ALL 13 endpoints |
| `src-tauri/src/db.rs` | rusqlite layer — mirrors `sqlite-adapter.ts` exactly (same schema, pragmas, seeding) |
| `src-tauri/src/plans.rs` | Plan seed data — mirrors `src/lib/plans.ts` (env overrides included) |
| `src-tauri/src/lib.rs` | Server bootstrap, DB path resolution, desktop/headless entry |
| `src-tauri/src/main.rs` | Binary entry |
| `src-tauri/tauri.conf.json` | Window config, bundle config, build commands |
| `src/lib/api-client.ts` | `apiFetch()` — rewrites `/api/*` to `127.0.0.1:3017` inside Tauri; relative URLs in browser |
| `scripts/tauri-frontend-export.mjs` | Static-export build (moves `api` + `saas-admin` aside, restores them after) |

`fetch` call sites patched to `apiFetch`: `src/lib/sms-store.ts` (3),
`src/components/sms/modules/UsersSettings.tsx` (2).

---

## 3. Endpoint map (Rust = Next.js, 1:1)

| Method | Endpoint | Next.js source |
|---|---|---|
| GET | `/api/state` | `app/api/state/route.ts` |
| POST | `/api/state` (`{state}` or `{key,value}`) | same |
| DELETE | `/api/state` | same |
| GET | `/api/state/health` | `app/api/state/health/route.ts` |
| GET | `/api/plans` | `app/api/plans/route.ts` |
| GET | `/api/saas-admin/plans` | `app/api/saas-admin/plans/route.ts` |
| PATCH | `/api/saas-admin/plans` | same |
| POST | `/api/saas-admin/plans/update` (form) | `.../plans/update/route.ts` |
| POST | `/api/saas-admin/schools/{id}/change-plan` (form) | same |
| POST | `/api/saas-admin/schools/{id}/suspend` (form) | same |
| POST | `/api/saas-admin/schools/{id}/reactivate` (form) | same |
| POST | `/api/saas-admin/schools/{id}/extend-trial` (form) | same |

Verified: **64 automated contract tests, all passing** (`scripts/test-rust-api.py`)
— state round-trips, stats format, plan seeding, price display, redirects,
validation messages, CORS, audit trail.

---

## 4. Commands

```bash
# Desktop app (dev): Next dev server + Tauri window + Rust API on 3017
npm run tauri:dev

# Desktop app (production installer)
npm run tauri:build        # → src-tauri/target/release/bundle/{nsis,msi,...}

# Run ONLY the Rust backend (headless, no GUI)
npm run backend:rust:dev   # debug build
npm run backend:rust       # release build
# Optional: also serve the exported frontend from the same binary
SMS_STATIC_DIR=out npm run backend:rust

# Web mode (unchanged)
npm run dev
```

### Build requirements (developer machine)

| OS | Requirements |
|---|---|
| **Windows** | Node.js + Rust (`rustup`). Nothing else — WebView2 SDK fetched by cargo. |
| **Linux** | Node.js + Rust + `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev` |
| **macOS** | Node.js + Rust + Xcode CLT |

> Headless mode (`--no-default-features`) needs **no GUI libs** — that is how
> the backend was compile-checked and tested in CI/sandboxes.

---

## 5. Where is the data stored?

| Mode | SQLite file |
|---|---|
| Desktop (production) | OS app-data dir, e.g. Windows `%APPDATA%\com.edudesk.schoolmanagement\school-data.db` |
| Desktop (dev) | `./school-data.db` in the repo (shared with the Next dev server — browser and desktop see the same data) |
| Headless | `./school-data.db` or `SMS_DB_PATH` env |
| Override (any mode) | `SMS_DB_PATH=/path/to/db` |

Backup: the in-app **Settings → Backup Now (JSON)** button works in desktop
mode too (it calls the Rust backend).

## 6. Configuration (env vars)

| Var | Default | Meaning |
|---|---|---|
| `TAURI_API_PORT` | `3017` | Rust API port (falls back +1..+20 if busy) |
| `NEXT_PUBLIC_TAURI_API_PORT` | `3017` | Must match the above if changed (frontend, baked at build) |
| `SMS_DB_PATH` | see table above | SQLite file location |
| `SMS_STATIC_DIR` | unset | Headless only: serve this folder as the frontend |
| `PLAN_*` | see `plans.rs` | Plan price/limit seed overrides (same as TS) |

## 7. Notes

- The `/saas-admin` console remains **web-only** (it is server-rendered Next
  pages that read the DB directly). In the desktop bundle it is excluded by
  the export script. Everything else is identical.
- The Electron setup is untouched and still works — you can compare both
  desktop shells (`npm run desktop:build:win` vs `npm run tauri:build`).
- `scripts/test-rust-api.py` runs the full contract suite against a live
  headless server (start it with `npm run backend:rust:dev`).

## 8. Verification log

- **2026-12-22** — Deep backend audit vs the Next.js handlers: 8 parity
  defects found and fixed (REAL/float plan values, `value: null` in
  POST /api/state, raw `updatedAt` format, JS parseInt/parseFloat
  semantics incl. days=0 → 7, 307 redirects, SAAS_ADMIN_TOKEN check,
  5 s busy_timeout, desktop dev DB path). Contract suite: 70/70 PASS.
- **2026-12-21** — `cargo check --no-default-features` passes clean
  (rustc 1.100.1, headless mode, all dependencies compile).
- **2026-12-21** — Live smoke test of the headless server (`cargo run --no-default-features`,
  `SMS_DB_PATH=/tmp/smoke.db`): `GET /api/state/health` returns SQLite OK;
  `POST /api/state` round-trips `{key, value}` pairs; `GET /api/state` returns
  the saved collection plus stats; `GET /api/plans` serves the seeded plans.
  All responses byte-identical to the Next.js handlers.
