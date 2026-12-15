@echo off
setlocal
echo ============================================================
echo   SIMLAPOR Satdik - Pembuatan Aplikasi Windows (.exe)
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js belum terpasang. Unduh Node.js LTS dari https://nodejs.org terlebih dahulu.
  pause
  exit /b 1
)

echo [1/4] Memasang dependensi proyek...
call npm install --legacy-peer-deps --no-audit --no-fund
if errorlevel 1 goto :fail

echo.
echo [2/4] Membangun tampilan web (Vite)...
call npm run build
if errorlevel 1 goto :fail

echo.
echo [3/4] Membundel server lokal dan menyiapkan paket Electron...
call npm run build:server
if errorlevel 1 goto :fail

echo.
echo [4/4] Mengemas aplikasi menjadi Windows .exe (Installer + Portable)...
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npx --yes electron-builder@26.18.0 --projectDir dist-app --win --publish never
if errorlevel 1 goto :fail

echo.
echo ============================================================
echo   SELESAI! File .exe tersedia di folder "release\":
echo   - SIMLAPOR-Satdik-Setup-1.0.0.exe (Installer)
echo   - SIMLAPOR-Satdik-Portable-1.0.0.exe (Langsung Jalan)
echo ============================================================
pause
exit /b 0

:fail
echo.
echo [GAGAL] Proses build berhenti karena terjadi error di atas.
pause
exit /b 1
