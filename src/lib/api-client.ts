// ═══════════════════════════════════════════════════════════════
// API client — routes /api/* to the right backend automatically.
//
// Browser mode (Next.js dev / web deployment):
//   fetch("/api/state") → Next.js route handlers → better-sqlite3
//
// Desktop mode (Tauri — detected via window.__TAURI_INTERNALS__):
//   apiFetch("/api/state") → http://127.0.0.1:3017/api/state
//                            → embedded Rust (axum) backend → rusqlite
//
// The Rust backend returns byte-identical JSON, so nothing else in
// the app changes. All /api calls in the app MUST use apiFetch()
// instead of raw fetch() so they work in both modes.
// ═══════════════════════════════════════════════════════════════

// Default port must match src-tauri/src/lib.rs (DEFAULT_PORT).
const DEFAULT_TAURI_PORT = 3017;

/** Detect the Tauri desktop runtime (works in dev + production). */
export function isTauri(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { __TAURI_INTERNALS__?: unknown };
  return Boolean(w.__TAURI_INTERNALS__) || window.location.protocol === "tauri:";
}

/** Rewrite /api/* URLs to the embedded Rust server when in Tauri. */
export function apiUrl(path: string): string {
  if (!path.startsWith("/api/")) return path;
  if (!isTauri()) return path;
  const port =
    (typeof process !== "undefined" && process.env.NEXT_PUBLIC_TAURI_API_PORT) ||
    DEFAULT_TAURI_PORT;
  return `http://127.0.0.1:${port}${path}`;
}

/** Drop-in fetch replacement for all /api/* calls in the app. */
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  return fetch(apiUrl(path), init);
}
