// ═══════════════════════════════════════════════════════════════
// Tauri frontend export — run by `npm run tauri:build`.
//
// `next build` with output:"export" cannot include route handlers
// (src/app/api) or server-rendered pages (src/app/saas-admin reads
// the DB directly). In the desktop app the Rust backend serves the
// API instead, so we temporarily move those folders aside, build a
// static bundle into out/, then restore them.
//
// Cross-platform (Windows / macOS / Linux) — plain Node, no shell.
// ═══════════════════════════════════════════════════════════════

import { renameSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appDir = path.join(root, "src", "app");
const backupDir = path.join(root, ".tauri-export-backup");

// Folders that must be excluded from the static export.
const targets = ["api", "saas-admin"];

function moveToBackup(name) {
  const src = path.join(appDir, name);
  const dst = path.join(backupDir, name);
  if (!existsSync(src)) return false;
  mkdirSync(backupDir, { recursive: true });
  if (existsSync(dst)) rmSync(dst, { recursive: true, force: true });
  renameSync(src, dst);
  return true;
}

function restore(name) {
  const src = path.join(backupDir, name);
  const dst = path.join(appDir, name);
  if (existsSync(src)) {
    renameSync(src, dst);
    console.log(`[tauri-export] restored src/app/${name}`);
  }
}

const moved = targets.filter(moveToBackup);
if (moved.length > 0) {
  console.log(`[tauri-export] moved aside: ${moved.join(", ")}`);
}

let status = 0;
try {
  const res = spawnSync("npx", ["next", "build"], {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, TAURI_EXPORT: "1" },
  });
  status = res.status ?? 1;
  if (status === 0) {
    console.log("[tauri-export] static frontend written to out/ (Tauri will bundle it)");
  }
} finally {
  // ALWAYS restore everything, even if the build failed.
  // NOTE: clean up the backup dir only AFTER all restores.
  for (const t of moved) restore(t);
  try { rmSync(backupDir, { recursive: true, force: true }); } catch {}
}

if (status !== 0) {
  console.error("[tauri-export] next build FAILED — server folders restored");
  process.exit(status);
}
