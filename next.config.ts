import type { NextConfig } from "next";

// When TAURI_EXPORT=1 (desktop build via scripts/tauri-frontend-export.mjs),
// export a static frontend bundle that Tauri ships inside the .exe.
// The /api calls are handled by the embedded Rust backend (src-tauri/).
// In normal web mode we keep the standalone server (API routes included).
const isTauriExport = process.env.TAURI_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(isTauriExport
    ? { output: "export" as const, images: { unoptimized: true } }
    : { output: "standalone" as const }),
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  allowedDevOrigins: ["*.space-z.ai", "*.z.ai"],
};

export default nextConfig;
