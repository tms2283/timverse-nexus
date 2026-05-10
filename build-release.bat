@echo off
REM Builds a release installer for AI IDE Hub.
REM Output: src-tauri\target\release\bundle\
set CARGO_HOME=%USERPROFILE%\.cargo
set RUSTUP_HOME=%USERPROFILE%\.rustup
set PATH=%USERPROFILE%\.rustup\toolchains\stable-x86_64-pc-windows-msvc\bin;%USERPROFILE%\.cargo\bin;%PATH%
cd /d "%~dp0"
echo Building release installer...
npm run tauri:build
