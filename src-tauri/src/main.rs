// ═══════════════════════════════════════════════════════════════
// EduDesk SMS binary entry point.
//
//   desktop build (default):  Tauri window + embedded Rust backend
//   headless build:           cargo run --no-default-features
//                             (or: npm run backend:rust)
// ═══════════════════════════════════════════════════════════════

// Hide the console window in release desktop builds on Windows.
#![cfg_attr(all(not(debug_assertions), feature = "desktop"), windows_subsystem = "windows")]

fn main() {
    #[cfg(feature = "desktop")]
    {
        edudesk_sms::desktop_run();
    }

    #[cfg(not(feature = "desktop"))]
    {
        edudesk_sms::headless_run();
    }
}
