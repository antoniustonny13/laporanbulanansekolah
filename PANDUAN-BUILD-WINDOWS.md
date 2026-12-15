# Panduan Membuat File Windows `.exe` (SIMLAPOR Satdik)

Proyek ini sudah dilengkapi konfigurasi Electron penuh untuk menghasilkan dua berkas Windows 64-bit:
- `SIMLAPOR-Satdik-Setup-1.0.0.exe` (Installer lengkap dengan shortcut Desktop & Start Menu)
- `SIMLAPOR-Satdik-Portable-1.0.0.exe` (Versi portabel, langsung dijalankan tanpa instalasi)

Data laporan dan akun operator otomatis tersimpan aman di folder pengguna Windows (`%APPDATA%\SIMLAPOR Satdik\data\simlapor-db.json`).

## Cara 1: Build Langsung di Komputer Windows (Paling Mudah)
1. Unduh proyek ini (Export / Download ZIP) lalu ekstrak di komputer Windows.
2. Pastikan **Node.js 20+** sudah terpasang ([https://nodejs.org](https://nodejs.org)).
3. Klik dua kali file **`build-windows.bat`** (atau jalankan `npm install` lalu `npm run dist:win` di Command Prompt / PowerShell).
4. Setelah selesai, ambil file `.exe` di folder **`release/`**.

## Cara 2: Build Otomatis via GitHub Actions (Tanpa Install Node di PC)
1. Ekspor/push proyek ini ke repositori GitHub Anda.
2. Buka tab **Actions** → pilih workflow **Build Windows EXE** → klik **Run workflow**.
3. Setelah selesai (±2 menit), unduh artifact **`SIMLAPOR-Satdik-Windows-EXE`** berisi file `.exe` siap pakai.
