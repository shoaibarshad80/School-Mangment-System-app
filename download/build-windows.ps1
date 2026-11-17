# ═══════════════════════════════════════════════════════════════
# EduDesk SMS — Windows Build Script (PowerShell)
# Run: powershell -ExecutionPolicy Bypass -File build-windows.ps1
# ═══════════════════════════════════════════════════════════════

Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  EduDesk SMS - Windows Build Script" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "ERROR: Node.js is not installed!" -ForegroundColor Red
    Write-Host "Please install from: https://nodejs.org/"
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host "[1/4] Installing dependencies..." -ForegroundColor Yellow
npm install
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: npm install failed!" -ForegroundColor Red; Read-Host "Press Enter"; exit 1 }
Write-Host "Done." -ForegroundColor Green
Write-Host ""

Write-Host "[2/4] Building Next.js production build..." -ForegroundColor Yellow
npm run build
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: Build failed!" -ForegroundColor Red; Read-Host "Press Enter"; exit 1 }
Write-Host "Done." -ForegroundColor Green
Write-Host ""

Write-Host "[3/4] Building Windows .exe installer..." -ForegroundColor Yellow
npx electron-builder --win nsis
if ($LASTEXITCODE -ne 0) { Write-Host "ERROR: Electron build failed!" -ForegroundColor Red; Read-Host "Press Enter"; exit 1 }
Write-Host "Done." -ForegroundColor Green
Write-Host ""

Write-Host "[4/4] Build complete!" -ForegroundColor Green
Write-Host ""
Write-Host "The installer is at:" -ForegroundColor White
Write-Host "  dist-electron\EduDesk SMS Setup 0.2.0.exe" -ForegroundColor Green
Write-Host ""
Write-Host "Double-click it to install EduDesk SMS on Windows." -ForegroundColor White
Write-Host ""
Read-Host "Press Enter to exit"
