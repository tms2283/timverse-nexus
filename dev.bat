@echo off
REM Helper to run `npm run tauri:dev` from a shell where rustup may not be in PATH.
REM Uses %USERPROFILE% so it works for any Windows user.
set CARGO_HOME=%USERPROFILE%\.cargo
set RUSTUP_HOME=%USERPROFILE%\.rustup
set PATH=%USERPROFILE%\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin;%USERPROFILE%\.cargo\bin;%PATH%
cd /d "%~dp0"
npm run tauri:dev
