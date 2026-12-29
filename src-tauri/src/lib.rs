// ═══════════════════════════════════════════════════════════════
// EduDesk SMS — Rust backend entry
//
// Two run modes:
//
// 1. DESKTOP (default feature "desktop"):
//    Tauri opens a native window and spawns the Rust API server on
//    127.0.0.1:3017. The bundled frontend talks to it via apiFetch().
//    Offline-first: all data lives in a local SQLite file.
//
// 2. HEADLESS (`cargo run --no-default-features`, or the
//    `backend:rust` npm script):
//    Just the Rust API server — used for server deployments, CI, and
//    testing without GUI libraries. Optionally serves the exported
//    frontend from SMS_STATIC_DIR.
// ═══════════════════════════════════════════════════════════════

pub mod api;
pub mod db;
pub mod plans;

use std::path::PathBuf;
use std::sync::Arc;

/// Default local API port (override with TAURI_API_PORT).
/// The frontend's api-client.ts uses the same default.
pub const DEFAULT_PORT: u16 = 3017;

pub fn api_port() -> u16 {
    std::env::var("TAURI_API_PORT")
        .ok()
        .and_then(|v| v.trim().parse::<u16>().ok())
        .unwrap_or(DEFAULT_PORT)
}

/// Resolve the DB path:
///   1. SMS_DB_PATH env (absolute or relative to cwd)
///   2. In desktop DEV mode → ./school-data.db (shared with the Next.js
///      dev server, so browser mode and desktop mode see the same data)
///   3. In desktop PROD mode → OS app-data dir (passed in by the caller)
pub fn resolve_db_path(explicit: Option<PathBuf>) -> PathBuf {
    if let Ok(p) = std::env::var("SMS_DB_PATH") {
        if !p.trim().is_empty() {
            let path = PathBuf::from(p.trim());
            return if path.is_absolute() { path } else { std::env::current_dir().unwrap_or_default().join(path) };
        }
    }
    explicit.unwrap_or_else(|| PathBuf::from("school-data.db"))
}

/// Open the DB, build the router, bind a port (with small fallback
/// range in case 3017 is taken) and serve forever. Runs inside the
/// caller's tokio runtime.
async fn serve(db_path: PathBuf, static_dir: Option<PathBuf>, port: u16) -> Result<u16, String> {
    let database = db::Db::open(&db_path)?;
    let shared = Arc::new(api::AppState { db: database });

    let mut router = api::router(shared);
    if let Some(dir) = static_dir {
        // Headless web mode: serve the exported Next.js frontend too,
        // so ONE Rust binary is the whole backend.
        // (tower-http 0.6.11+: ServeDir lives under services::fs)
        router = router.fallback_service(tower_http::services::fs::ServeDir::new(dir));
    }

    for candidate in port..port + 20 {
        match tokio::net::TcpListener::bind(("127.0.0.1", candidate)).await {
            Ok(listener) => {
                println!(
                    "[Rust backend] EduDesk SMS API listening on http://127.0.0.1:{} (db: {})",
                    candidate,
                    db_path.display()
                );
                axum::serve(listener, router)
                    .await
                    .map_err(|e| e.to_string())?;
                return Ok(candidate);
            }
            Err(_) => continue, // port busy — try the next one
        }
    }
    Err(format!("no free port found in range {}..{}", port, port + 20))
}

// ═══════════════════════════════════════════════════════════════
// Headless mode (no GUI) — `cargo run --no-default-features`
// ═══════════════════════════════════════════════════════════════

pub fn headless_run() {
    let port = api_port();
    let db_path = resolve_db_path(None);
    let static_dir = std::env::var("SMS_STATIC_DIR").ok().map(PathBuf::from);

    let rt = tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .expect("failed to build tokio runtime");
    if let Err(e) = rt.block_on(serve(db_path, static_dir, port)) {
        eprintln!("[Rust backend] fatal: {}", e);
        std::process::exit(1);
    }
}

// ═══════════════════════════════════════════════════════════════
// Desktop mode (Tauri window + embedded API server)
// ═══════════════════════════════════════════════════════════════

#[cfg(feature = "desktop")]
pub fn desktop_run() {
    use tauri::Manager;

    tauri::Builder::default()
        .setup(|app| {
            let port = api_port();

            // PROD (no SMS_DB_PATH): store data in the OS app-data dir
            // (e.g. %APPDATA%/com.edudesk.schoolmanagement on Windows).
            let prod_path = app
                .path()
                .app_data_dir()
                .ok()
                .map(|dir| dir.join("school-data.db"));

            // DEV builds: resolve to the PROJECT ROOT school-data.db so the
            // desktop session shares the DB with `npm run dev` (browser
            // mode), exactly as documented. The old cwd-relative default
            // resolved to src-tauri/school-data.db (tauri dev runs with
            // src-tauri as cwd), silently splitting the two data stores.
            let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join("school-data.db");

            let db_path = if cfg!(debug_assertions) {
                resolve_db_path(Some(dev_path))
            } else {
                resolve_db_path(prod_path)
            };

            println!(
                "[Rust backend] starting API server on 127.0.0.1:{} (db: {})",
                port,
                db_path.display()
            );

            // Spawn the API server on its own thread + runtime so the
            // Tauri event loop stays responsive.
            std::thread::spawn(move || {
                let rt = tokio::runtime::Builder::new_multi_thread()
                    .enable_all()
                    .build()
                    .expect("failed to build tokio runtime for API server");
                if let Err(e) = rt.block_on(serve(db_path, None, port)) {
                    eprintln!("[Rust backend] fatal: {}", e);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running EduDesk SMS");
}
