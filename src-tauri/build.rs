// Tauri build script — validates tauri.conf.json, generates the
// Windows resource manifest and capability codegen.
//
// Only runs for the desktop build. In headless mode
// (`cargo check/run --no-default-features`) there is no Tauri
// context, so the build script is a no-op.
fn main() {
    #[cfg(feature = "desktop")]
    {
        tauri_build::build()
    }

    #[cfg(not(feature = "desktop"))]
    {
        println!("cargo:rerun-if-changed=tauri.conf.json");
        println!("cargo:rerun-if-changed=build.rs");
    }
}
