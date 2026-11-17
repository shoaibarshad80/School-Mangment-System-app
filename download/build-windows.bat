@echo off
REM ═══════════════════════════════════════════════════════════════
REM EduDesk SMS — Windows Build Script
REM Run this on a Windows machine to build the .exe installer
REM ═══════════════════════════════════════════════════════════════

echo ============================================
echo   EduDesk SMS - Windows Build Script
echo ============================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed!
    echo Please install from: https://nodejs.org/
    pause
    exit /b 1
)

echo [1/4] Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo ERROR: npm install failed!
    pause
    exit /b 1
)
echo Done.
echo.

echo [2/4] Building Next.js production build...
call npm run build
if %errorlevel% neq 0 (
    echo ERROR: Build failed!
    pause
    exit /b 1
)
echo Done.
echo.

echo [3/4] Building Windows .exe installer...
call npx electron-builder --win nsis
if %errorlevel% neq 0 (
    echo ERROR: Electron build failed!
    pause
    exit /b 1
)
echo Done.
echo.

echo [4/4] Build complete!
echo.
echo The installer is at:
echo   dist-electron\EduDesk SMS Setup 0.2.0.exe
echo.
echo Double-click it to install EduDesk SMS on Windows.
echo.
pause
