import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'dist-offline');
const landingDownloads = path.join(root, 'landing', 'downloads');
const zipPath = path.join(landingDownloads, 'pondo-pc-offline.zip');

// 1. Build relative-path production bundle for local offline PC usage
fs.rmSync(outDir, { recursive: true, force: true });
execSync('npx vite build --base=./ --outDir dist-offline', { stdio: 'inherit' });

// 2. Copy Pondo logo into landing/ as well
fs.mkdirSync(landingDownloads, { recursive: true });
const logoSrc = path.join(root, 'public', 'pondo-logo.png');
if (fs.existsSync(logoSrc)) {
  fs.copyFileSync(logoSrc, path.join(root, 'landing', 'pondo-logo.png'));
}

// 3. Add 1-click Windows launcher & plain-English offline guide inside the zip
const batContent = `@echo off
title Pondo Offline Money App
echo Starting Pondo locally on http://127.0.0.1:4175 ...
where node >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:4175/"
  npx --yes serve -s "%~dp0" -l 4175
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" "http://127.0.0.1:4175/"
  python -m http.server 4175 --directory "%~dp0"
  goto :eof
)
start "" "%~dp0index.html"
`;

const readmeContent = `Pondo — 100% Offline PC Package
================================

How to run Pondo locally on your PC (no internet required):

Option 1 (Windows — Recommended):
  Double-click "Open-Pondo-Windows.bat". It launches Pondo locally in your browser
  with full IndexedDB offline storage.

Option 2 (Mac / Linux):
  Open Terminal in this folder and run:
    python3 -m http.server 4175
  Then open http://127.0.0.1:4175/ in Chrome, Edge, or Safari.

Your data stays 100% private on your computer. Use "Save a Copy" in History
anytime to back up or transfer your ledger to your phone.
`;

fs.writeFileSync(path.join(outDir, 'Open-Pondo-Windows.bat'), batContent, 'utf8');
fs.writeFileSync(path.join(outDir, 'README-OFFLINE.txt'), readmeContent, 'utf8');

// 4. Package into landing/downloads/pondo-pc-offline.zip (cross-platform: .NET ZipFile on Win, zip on Linux/CI)
fs.rmSync(zipPath, { force: true });
if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${outDir}', '${zipPath}')"`,
    { stdio: 'inherit' }
  );
} else {
  execSync(`cd "${outDir}" && zip -rq "${zipPath}" .`, { stdio: 'inherit' });
}

fs.rmSync(outDir, { recursive: true, force: true });
console.log(`Created offline PC package: ${zipPath}`);
