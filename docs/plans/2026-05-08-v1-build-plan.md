# AI IDE Hub — V1 Build Plan

**Spec:** `docs/specs/2026-05-08-ai-ide-hub-spec.md`  
**Date:** 2026-05-08  
**Estimated total:** 4–6 weeks solo, building incrementally with a working app at every phase end.

---

## Guiding principles

- Every phase ends with a **runnable app**. Never more than one phase of broken state.
- Build backend command first, wire frontend second. Don't design UI for features that don't work yet.
- Resist adding anything not in the spec. If an idea comes up mid-build, write it in a `NOTES.md` and keep moving.

---

## Phase 0 — Scaffold (½ day)

**Goal:** `cargo tauri dev` launches a window with a sidebar and placeholder screens.

Tasks:
1. `cargo create-tauri-app ai-ide-hub` — choose React + TypeScript template
2. Install frontend deps: `react-router-dom`, `zustand`, `tailwindcss`, `@tailwindcss/typography`, `react-markdown`, `@monaco-editor/react`
3. Create 5 placeholder route components: `Library`, `SkillDetail`, `Matrix`, `Marketplace`, `Settings`
4. Build a sidebar nav with icons linking to each route
5. Add light/dark mode toggle (Tailwind `dark:` classes, store preference in localStorage)
6. Verify: app launches, sidebar works, dark mode toggles

**Deliverable:** Empty but navigable shell.

---

## Phase 1 — Config + IDE Detection (1–2 days)

**Goal:** App reads/writes `config.json` and shows detected IDEs in Settings.

### Backend (`src-tauri/src/config.rs`)
1. Define `Config` struct: `library_path`, `ide_overrides` (HashMap), `marketplace_sources` (Vec)
2. Implement `read_config()` — read from `{app_config_dir}/config.json`, create with defaults if missing
3. Implement `write_config(config: Config)` — serialize and write
4. Register both as Tauri commands

### Backend (`src-tauri/src/ide.rs`)
5. Define `IdeTarget` struct: `id`, `name`, `install_path`, `detected: bool`
6. Define the lookup table — hardcode the 8 IDEs and their candidate paths (see spec §IDE Detection)
7. Implement `detect_ides()` — iterate candidates, `Path::exists()` check, return Vec<IdeTarget>
8. Register as Tauri command

### Frontend (`src/screens/Settings.tsx`)
9. On mount: call `read_config` and `detect_ides`
10. Show detected IDEs list with their resolved paths
11. "Re-scan IDEs" button calls `detect_ides` again
12. Library path: show current value, folder picker button calls `dialog::open` (Tauri dialog plugin), writes updated config
13. Add IDE manually: name + path text inputs + "Add" button → writes to `config.ide_overrides`
14. Marketplace sources list: add/remove URL entries → writes config

**Verify:** Settings screen shows your real IDEs. Change library path, reopen app, path is remembered.

---

## Phase 2 — Library Screen (1–2 days)

**Goal:** Library screen lists all skills in the configured folder.

### Backend (`src-tauri/src/library.rs`)
1. Define `SkillMeta` struct: `name`, `path`, `modified_at` (Unix timestamp), `has_assets`, `tags` (Vec<String>)
2. Implement `scan_library(library_path: String)` — `fs::read_dir`, one entry per subfolder that contains a `SKILL.md`. Parse YAML frontmatter for tags if present (use `gray_matter` crate or simple regex for `tags:` line).
3. Implement `read_skill(skill_path: String)` → returns `{ markdown: String, assets: Vec<{ name, size, path }> }`
4. Implement `write_skill(skill_path: String, content: String)` → `fs::write`
5. Register all three as commands

### Frontend (`src/screens/Library.tsx`)
6. On mount: call `scan_library` with path from config
7. Show skills as a card grid (name, tag pills, asset count, last modified)
8. Search input filters by name client-side
9. Tag filter chips filter by tag client-side
10. "New Skill" button: prompt for name → `invoke('write_skill', { path: library/name/SKILL.md, content: blank template })` → refresh list
11. Click card → navigate to `/skill/:encodedPath`

### Frontend (`src/screens/SkillDetail.tsx`)
12. Read `skill_path` from route params
13. On mount: call `read_skill`
14. Render markdown with `react-markdown` + `@tailwindcss/typography`
15. Assets section: list files with name + size. "Add Asset" → `dialog::open` (file picker) → copy file into `assets/` via a new `add_asset(skill_path, src_path)` Tauri command
16. "Edit" button: swap markdown view for Monaco editor pre-filled with raw text. "Save" calls `write_skill`. "Cancel" reverts.

**Verify:** Skills in your real library folder appear. Edit and save a SKILL.md. Add an asset file.

---

## Phase 3 — Install Matrix (1–2 days)

**Goal:** Matrix screen shows install status and can sync skills to IDEs.

### Backend (`src-tauri/src/install.rs`)
1. Define `InstallStatus` enum: `Current`, `Outdated`, `Missing`
2. Implement `get_install_status(library_path, ide_targets)` — for each (skill, ide) pair:
   - Build the expected install path: `{ide.install_path}/{skill_name}/SKILL.md`
   - If file doesn't exist → `Missing`
   - If `installed.modified_at < library.modified_at` → `Outdated`
   - Else → `Current`
   - Return `Vec<{ skill_name, ide_id, status }>`
3. Implement `install_skill(skill_path, ide_install_path)` — `fs::create_dir_all` + recursive copy of the skill folder
4. Implement `sync_all(library_path, ide_targets)` — call `install_skill` for every Missing or Outdated entry
5. Register all as commands

### Frontend (`src/screens/Matrix.tsx`)
6. On mount: call `scan_library`, `detect_ides`, then `get_install_status`
7. Render table — skills as rows, IDEs as columns. Header row shows IDE names.
8. Cells: green ✓ for Current, yellow ⚠ for Outdated, red ✗ for Missing
9. Click a cell → call `install_skill` for that pair → refresh status
10. "Sync All" button → call `sync_all` → refresh status. Show a brief toast on completion.

**Verify:** Open Matrix. Install a skill to one IDE manually. Verify the file appears on disk. Edit the library copy, reopen Matrix, verify it shows ⚠. Click Sync All, verify it turns ✓.

---

## Phase 4 — Marketplace (1–2 days)

**Goal:** Browse a GitHub-hosted skill repo and add skills to your library.

### Backend (`src-tauri/src/marketplace.rs`)
1. Define `MarketplaceSkill` struct: `name`, `path_in_repo`, `has_assets`
2. Implement `fetch_marketplace(repo: String, branch: String)` — call `https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1`. Parse the flat tree into skill folders (entries where `path` ends in `/SKILL.md`). Return `Vec<MarketplaceSkill>`.
3. Implement `fetch_skill_preview(repo, branch, skill_path)` — fetch raw SKILL.md content: `https://raw.githubusercontent.com/{repo}/{branch}/{skill_path}/SKILL.md`
4. Implement `download_skill(repo, branch, skill_path, library_path)` — fetch SKILL.md + all files under `assets/` (enumerate from the tree), write to `{library_path}/{skill_name}/`. Use `reqwest` (already a Tauri dep).
5. Register all as commands

### Frontend (`src/screens/Marketplace.tsx`)
6. Left panel: list of configured marketplace sources (from config). Click one to load it.
7. On source select: call `fetch_marketplace`, display skill list (name, has_assets indicator)
8. Click a skill: call `fetch_skill_preview`, render markdown in right panel
9. "Add to Library" button: call `download_skill` → show success toast → optionally navigate to Matrix

**Verify:** Browse the Anthropic public skills repo. Preview a skill. Add it to your library. Verify the folder appears on disk.

---

## Phase 5 — Polish + Packaging (2–3 days)

**Goal:** Shippable installer with no rough edges.

1. **Error handling:** wrap all Tauri commands in proper `Result<T, String>` returns. Show user-friendly error toasts on the frontend for common failures (path not found, network error, permission denied).
2. **Loading states:** add spinners/skeletons on Library, Matrix, and Marketplace while data is loading.
3. **Empty states:** friendly messages when library is empty, no IDEs detected, marketplace source fails to load.
4. **Zustand store:** lift shared state (config, detected IDEs, library skills) into a global store so screens don't re-fetch unnecessarily.
5. **App icon:** design or find a simple icon. Add to Tauri config.
6. **Window size:** set sensible min-width/height in `tauri.conf.json` (~900×600).
7. **Build and test installers:**
   - Windows: `cargo tauri build` → `.msi`
   - macOS: `cargo tauri build` → `.dmg` (requires macOS machine or CI)
   - Linux: `cargo tauri build` → `.AppImage`
8. **Run through all 12 acceptance criteria** from the spec. Fix anything that fails.

---

## Dependency reference

```toml
# Cargo.toml additions
[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
tokio = { version = "1", features = ["full"] }
reqwest = { version = "0.12", features = ["json"] }
walkdir = "2"
dirs = "5"

# Optional: YAML frontmatter parsing
gray_matter = "0.2"
```

```json
// package.json additions
"react-router-dom": "^6",
"zustand": "^5",
"react-markdown": "^9",
"@monaco-editor/react": "^4",
"@tailwindcss/typography": "^0.5"
```

---

## What to build if you get stuck

If any phase feels too large, split it: build the Rust command and test it with a hardcoded `invoke()` call in the browser console before building the UI for it. Tauri's `invoke` is callable from DevTools — use this to validate backend logic independently.

---

## Out of scope reminders (do not build these)

- No database — if you find yourself reaching for SQLite, stop and ask whether the filesystem already has the answer
- No authentication — marketplace sources are public GitHub repos only in V1
- No symlinks — copy only; symlinks are a V2 option
- No MCP management — that's a separate app or a V2 feature
- No auto-update of the app itself — users download new versions manually in V1

---

*End of build plan.*
