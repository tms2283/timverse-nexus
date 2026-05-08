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
1. Define `Config` struct: `library_path`, `ide_overrides` (HashMap), `marketplace_sources` (Vec), `migration_skipped` (bool)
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
15. "Export Library as ZIP" button — wired up in Phase 5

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
8. Search/URL input bar — if the value starts with `https://`, treat it as a URL import (wired in Phase 4); otherwise filter by name client-side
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

## Phase 3 — Install Matrix + Conflict Handling (1–2 days)

**Goal:** Matrix screen shows install status, can sync skills to IDEs, and handles collisions gracefully.

### Backend (`src-tauri/src/install.rs`)
1. Define `InstallStatus` enum: `Current`, `Outdated`, `Missing`
2. Define `ConflictInfo` struct: `skill_name`, `ide_id`, `existing_owner` (folder name of the skill already at that path)
3. Implement `get_install_status(library_path, ide_targets)` — for each (skill, ide) pair:
   - Build the expected install path: `{ide.install_path}/{skill_name}/SKILL.md`
   - If file doesn't exist → `Missing`
   - If `installed.modified_at < library.modified_at` → `Outdated`
   - Else → `Current`
   - Return `Vec<{ skill_name, ide_id, status }>`
4. Implement `install_skill(skill_path, ide_install_path, rename_to: Option<String>)`:
   - Check if `{ide_install_path}/{skill_name}/` already exists
   - If it does and its `SKILL.md` does NOT match the source skill, return `Err(ConflictInfo { existing_owner: folder_name })`
   - Otherwise: `fs::create_dir_all` + recursive copy (using `rename_to` as the folder name if provided)
5. Implement `sync_all(library_path, ide_targets)` — call `install_skill` for every Missing or Outdated entry; stop and return the first `ConflictInfo` encountered (frontend handles the modal, then resumes)
6. Register all as commands

### Frontend (`src/screens/Matrix.tsx`)
7. On mount: call `scan_library`, `detect_ides`, then `get_install_status`
8. Render table — skills as rows, IDEs as columns. Header row shows IDE names.
9. Cells: green ✓ for Current, yellow ⚠ for Outdated, red ✗ for Missing
10. Click a cell → call `install_skill` → if conflict returned, show conflict modal; else refresh status
11. Conflict modal: "Replace / Keep existing / Rename incoming" — on Rename, show a text input for the new folder name, then re-call `install_skill` with `rename_to`
12. "Sync All" button → call `sync_all` in a loop, pausing at each conflict for user input → refresh status. Show a brief toast on completion.

**Verify:** Open Matrix. Install a skill to one IDE manually. Verify the file appears on disk. Edit the library copy, reopen Matrix, verify it shows ⚠. Click Sync All, verify it turns ✓. Manually place a different skill folder at the same install path and verify the conflict modal appears.

---

## Phase 4 — Marketplace + URL Import (1–2 days)

**Goal:** Browse a GitHub-hosted skill repo, add skills to your library, and support direct URL import.

### Backend (`src-tauri/src/marketplace.rs`)
1. Define `MarketplaceSkill` struct: `name`, `path_in_repo`, `has_assets`
2. Implement `fetch_marketplace(repo: String, branch: String)` — call `https://api.github.com/repos/{repo}/git/trees/{branch}?recursive=1`. Parse the flat tree into skill folders (entries where `path` ends in `/SKILL.md`). Return `Vec<MarketplaceSkill>`.
3. Implement `fetch_skill_preview(repo, branch, skill_path)` — fetch raw SKILL.md content: `https://raw.githubusercontent.com/{repo}/{branch}/{skill_path}/SKILL.md`
4. Implement `download_skill(repo, branch, skill_path, library_path)` — fetch SKILL.md + all files under `assets/` (enumerate from the tree), write to `{library_path}/{skill_name}/`. Use `reqwest`.
5. Implement `import_from_url(url: String, library_path: String)`:
   - Parse the URL to determine type (github.com repo, github.com tree ref, raw file)
   - For repo/tree URLs: shallow clone with `git2` crate (`--depth 1`) into a temp dir, look for `SKILL.md` at root; if found, copy the folder into library; clean up temp dir
   - For raw `SKILL.md` URLs: download the file, create `{library_path}/{derived_name}/SKILL.md`
   - Return the skill name on success, or a descriptive error string
6. Register all as commands

### Frontend (`src/screens/Library.tsx` — URL import wiring)
7. In the search/URL bar: detect `https://` prefix on submit
8. If URL detected: show a small inline spinner, call `import_from_url`, on success refresh library and navigate to the new skill's detail page; on error show an inline error message below the bar

### Frontend (`src/screens/Marketplace.tsx`)
9. Left panel: list of configured marketplace sources (from config). Click one to load it.
10. On source select: call `fetch_marketplace`, display skill list (name, has_assets indicator)
11. Click a skill: call `fetch_skill_preview`, render markdown in right panel
12. "Add to Library" button: call `download_skill` → show success toast → optionally navigate to Matrix

**Verify:** Browse the Anthropic public skills repo. Preview a skill. Add it to your library. Paste a GitHub repo URL into the Library search bar and verify the skill is downloaded and appears in the library.

---

## Phase 5 — Migration + Export + Polish + Packaging (2–3 days)

**Goal:** Shippable installer with Skills-Manager migration, ZIP export, and no rough edges.

### Skills-Manager Migration
1. Implement `check_skills_manager()` — check `%LOCALAPPDATA%\Programs\skills-manager\` (Windows) and `~/.skills-manager/` (macOS/Linux). Return the found path or null.
2. Implement `import_skills_manager(sm_path: String, library_path: String)` — `walkdir` the SM path for any folder containing a `SKILL.md`; copy each into `{library_path}/`. Return count of imported skills.
3. On app first launch (config has no `migration_skipped` key and `check_skills_manager()` returns a path): show a one-time banner/modal — "Found Skills-Manager. Import your skills?" → "Import" calls `import_skills_manager` then writes `migration_skipped: true` to config → "Skip" just writes `migration_skipped: true`.
4. If SM path found but folder structure yields no `SKILL.md` files, show "No skills found. Point us at a folder instead?" with a folder picker fallback.

### Export as ZIP
5. Add `zip = "0.6"` to `Cargo.toml`
6. Implement `export_library_zip(library_path: String, dest_path: String)` — walk library root with `walkdir`, write all files into a ZIP archive at `dest_path`. Return the final file path.
7. Wire "Export Library as ZIP" button in Settings: call `dialog::save` to get dest path (default: `~/Downloads/ai-skills-backup-YYYYMMDD.zip`), then call `export_library_zip`, show a success toast with the file path.

### Polish
8. **Error handling:** wrap all Tauri commands in proper `Result<T, String>` returns. Show user-friendly error toasts for common failures (path not found, network error, permission denied, git clone failed).
9. **Loading states:** add spinners/skeletons on Library, Matrix, and Marketplace while data loads.
10. **Empty states:** friendly messages when library is empty, no IDEs detected, marketplace source fails to load.
11. **Zustand store:** lift shared state (config, detected IDEs, library skills) into a global store so screens don't re-fetch unnecessarily.
12. **App icon:** design or find a simple icon. Add to Tauri config.
13. **Window size:** set sensible min-width/height in `tauri.conf.json` (~900×600).

### Packaging
14. Build and test installers:
    - Windows: `cargo tauri build` → `.msi`
    - macOS: `cargo tauri build` → `.dmg` (requires macOS machine or CI)
    - Linux: `cargo tauri build` → `.AppImage`
15. Run through all **16 acceptance criteria** from the spec. Fix anything that fails.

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
zip = "0.6"
git2 = "0.18"       # for URL import of GitHub repos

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
- No CLI — desktop app only
- No authentication — marketplace sources are public GitHub repos only in V1
- No symlinks — copy only; symlinks are a V2 option
- No MCP management — that's a separate app or a V2 feature
- No auto-update of the app itself — users download new versions manually in V1

---

*End of build plan.*
